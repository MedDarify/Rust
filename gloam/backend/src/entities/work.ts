import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { Query } from '../core/ask.js';
import type { DocBlock, FileKind, MailLabel, Parts, Recipe } from '../views.js';
import { Id, Now, OneOf, To } from './columns.js';
import { User } from './people.js';

export const FILE_KINDS = ['SHEET', 'DOC', 'CODE', 'IMAGE', 'OTHER'] as const;
export const MAIL_LABELS = ['REPLY', 'FYI', 'NEWS'] as const;

@Entity()
export class Project {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text', default: '' }) about: string;
  /** What the engine has to know in every chat of this project. */
  @Column({ type: 'text', default: '' }) instructions: string;
  @Column({ type: 'int', default: 30 }) hue: number;
  @Now() updatedAt: Date;
}

/** A chat belongs to one person. Others see it only through its link. */
@Entity()
@Index(['userId', 'updatedAt'])
export class Chat {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => User, 'user_id', { onDelete: 'CASCADE' }) user: User;
  @Id() userId: string;
  @To(() => Project, 'project_id', { nullable: true }) project: Project | null;
  @Id({ nullable: true }) projectId: string | null;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'boolean', default: false }) pinned: boolean;
  @Column({ type: 'text', default: '' }) model: string;
  @Column({ type: 'text', nullable: true, unique: true }) shareToken: string | null;
  /** The last question to a table, so that "and in November?" works. */
  @Column({ type: 'jsonb', nullable: true }) lastQuery: { fileId: string; query: Query } | null;
  @Now() updatedAt: Date;
  @Now() createdAt: Date;
}

@Entity()
@Index(['chatId', 'seq'], { unique: true })
export class Message {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => Chat, 'chat_id', { onDelete: 'CASCADE' }) chat: Chat;
  @Id() chatId: string;
  @Column({ type: 'int' }) seq: number;
  @OneOf(['user', 'assistant'], 'speaker', { name: 'speaker' }) role: 'user' | 'assistant';
  @Column({ type: 'text' }) text: string;
  @Column({ type: 'jsonb', default: { steps: [], blocks: [], sources: [], next: [] } }) parts: Parts;
  @Column({ type: 'uuid', array: true, default: [] }) fileIds: string[];
  @Column({ type: 'text', default: '' }) model: string;
  @Column({ type: 'int', default: 0 }) tokens: number;
  @Column({ type: 'int', default: 0 }) credits: number;
  @Column({ type: 'int', default: 0 }) ms: number;
  /** 1 is good, -1 is bad. */
  @Column({ type: 'int', default: 0 }) feedback: number;
  @OneOf(['DONE', 'STOPPED', 'FAILED'], 'message_state', { default: 'DONE' }) state: 'DONE' | 'STOPPED' | 'FAILED';
  @Now() at: Date;
}

/** Files are for everyone in the workspace. */
@Entity('library_file')
@Index(['updatedAt'])
export class LibraryFile {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) name: string;
  @OneOf(FILE_KINDS, 'file_kind') kind: FileKind;
  @Column({ type: 'text' }) mime: string;
  @Column({ type: 'int' }) size: number;
  /** The words in the file, when it has some. */
  @Column({ type: 'text', nullable: true, select: false }) text: string | null;
  @Column({ type: 'boolean', default: false }) readable: boolean;
  @Column({ type: 'bytea', nullable: true, select: false }) data: Buffer | null;
  /** A picture made here. It is drawn from this, so it has no bytes. */
  @Column({ type: 'jsonb', nullable: true }) recipe: Recipe | null;
  /** "14 rows, 6 columns" */
  @Column({ type: 'text', default: '' }) note: string;
  @Column({ type: 'boolean', default: false }) starred: boolean;
  @To(() => Project, 'project_id', { nullable: true }) project: Project | null;
  @Id({ nullable: true }) projectId: string | null;
  @To(() => User, 'owner_id') owner: User;
  @Id() ownerId: string;
  @Now() updatedAt: Date;
  @Now() createdAt: Date;
}

@Entity()
export class Doc {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'jsonb' }) blocks: DocBlock[];
  /** Goes up with every change, so two people cannot overwrite each other. */
  @Column({ type: 'int', default: 1 }) version: number;
  @To(() => Project, 'project_id', { nullable: true }) project: Project | null;
  @Id({ nullable: true }) projectId: string | null;
  @To(() => User, 'owner_id') owner: User;
  @Id() ownerId: string;
  /** The chat it was started in. */
  @Id({ nullable: true }) chatId: string | null;
  @Now() updatedAt: Date;
  @Now() createdAt: Date;
}

@Entity()
@Index(['docId', 'version'], { unique: true })
export class DocVersion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @To(() => Doc, 'doc_id', { onDelete: 'CASCADE' }) doc: Doc;
  @Id() docId: string;
  @Column({ type: 'int' }) version: number;
  @Column({ type: 'text' }) title: string;
  @Column({ type: 'jsonb' }) blocks: DocBlock[];
  @Column({ type: 'text' }) by: string;
  @Column({ type: 'text', default: '' }) note: string;
  @Now() at: Date;
}

/** The shared inbox of the workspace. Nothing in here ever leaves the installation. */
@Entity()
@Index(['box', 'at'])
export class Mail {
  @PrimaryGeneratedColumn('uuid') id: string;
  @OneOf(['IN', 'SENT'], 'mail_box') box: 'IN' | 'SENT';
  @Column({ type: 'text' }) name: string;
  @Column({ type: 'text' }) address: string;
  @Column({ type: 'text' }) subject: string;
  @Column({ type: 'text' }) body: string;
  @OneOf(MAIL_LABELS, 'mail_label', { nullable: true }) label: MailLabel | null;
  @Column({ type: 'boolean', default: false }) urgent: boolean;
  @Column({ type: 'boolean', default: false }) read: boolean;
  /** For a sent letter: who sent it. For a received one: who answered it. */
  @Column({ type: 'text', nullable: true }) by: string | null;
  @Now() at: Date;
}
