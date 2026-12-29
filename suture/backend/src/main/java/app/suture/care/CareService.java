package app.suture.care;

import static app.suture.common.Calls.reply;

import app.suture.common.Problem;
import app.suture.proto.*;
import io.grpc.stub.StreamObserver;
import org.springframework.grpc.server.service.GrpcService;

/** The door of this service. Each call goes to the part that knows about it. */
@GrpcService
class CareService extends CareGrpc.CareImplBase {
  private static final Empty DONE = Empty.getDefaultInstance();
  private final Patients patients;
  private final Visits visits;

  CareService(Patients patients, Visits visits) {
    this.patients = patients;
    this.visits = visits;
  }

  private static Empty done(Runnable work) {
    work.run();
    return DONE;
  }

  @Override public void listPatients(Find q, StreamObserver<app.suture.proto.Patients> out) { reply(out, () -> patients.list(q)); }
  @Override public void getPatient(Id q, StreamObserver<PatientFile> out) { reply(out, () -> patients.file(q.getId())); }
  @Override public void savePatient(Patient q, StreamObserver<Patient> out) { reply(out, () -> patients.save(q)); }
  @Override public void addAllergy(Allergy q, StreamObserver<Empty> out) { reply(out, () -> done(() -> patients.addAllergy(q))); }
  @Override public void addMedicine(Medicine q, StreamObserver<Empty> out) { reply(out, () -> done(() -> patients.addMedicine(q))); }
  @Override public void renewMedicine(Renewal q, StreamObserver<Empty> out) { reply(out, () -> done(() -> patients.renew(q))); }
  @Override public void stopMedicine(Id q, StreamObserver<Empty> out) { reply(out, () -> done(() -> patients.stop(q.getId()))); }
  @Override public void seeResult(Id q, StreamObserver<Empty> out) { reply(out, () -> done(() -> patients.seeResult(q.getId()))); }
  @Override public void sendMessage(Message q, StreamObserver<Empty> out) { reply(out, () -> done(() -> patients.send(q))); }
  @Override public void search(Find q, StreamObserver<Hits> out) { reply(out, () -> patients.search(q)); }
  @Override public void getCounts(Find q, StreamObserver<PatientCounts> out) { reply(out, patients::counts); }

  @Override public void getWork(Find q, StreamObserver<ClinicalWork> out) { reply(out, () -> visits.work(q)); }
  @Override public void getVisit(Id q, StreamObserver<VisitFile> out) { reply(out, () -> visits.file(Problem.id(q.getId(), "visit"))); }
  @Override public void startVisit(Id q, StreamObserver<Visit> out) { reply(out, () -> visits.start(q.getId())); }
  @Override public void saveNote(Visit q, StreamObserver<VisitFile> out) { reply(out, () -> visits.save(q)); }
  @Override public void settleMedicine(Settle q, StreamObserver<VisitFile> out) { reply(out, () -> visits.settle(q)); }
  @Override public void signVisit(Id q, StreamObserver<Visit> out) { reply(out, () -> visits.sign(q.getId())); }
}
