import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { concat, filter, interval, map, merge, type Observable, of, Subject, takeUntil } from 'rxjs';
import type { LivePiece } from '../../views.js';

export type Piece = { data: unknown; type?: string };

/** News for the browsers that are open right now. Nothing is kept: a browser that comes later loads the lists anyway. */
@Injectable()
export class Live implements OnApplicationShutdown {
  private readonly news = new Subject<LivePiece>();
  private readonly closed = new Subject<void>();

  push(piece: LivePiece) {
    this.news.next(piece);
  }
  onApplicationShutdown() {
    this.closed.next();
  }
  /** Says hello first, and then something every 20 seconds, so nothing on the way closes a quiet connection. */
  private stream(pieces: Observable<Piece>): Observable<Piece> {
    const quiet = interval(20_000).pipe(map(() => ({ type: 'ping', data: '' })));
    return concat(of({ type: 'ping', data: '' }), merge(pieces, quiet)).pipe(takeUntil(this.closed));
  }
  shop() {
    return this.stream(this.news.pipe(map((data) => ({ data }))));
  }
  talk(id: string) {
    return this.stream(this.news.pipe(filter((p) => p.talkId === id), map(() => ({ data: 'changed' }))));
  }
}
