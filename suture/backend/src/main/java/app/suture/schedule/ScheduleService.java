package app.suture.schedule;

import static app.suture.common.Calls.reply;

import app.suture.proto.*;
import io.grpc.stub.StreamObserver;
import org.springframework.grpc.server.service.GrpcService;

/** The door of this service. Each call goes to the part that knows about it. */
@GrpcService
class ScheduleService extends ScheduleGrpc.ScheduleImplBase {
  private static final Empty DONE = Empty.getDefaultInstance();
  private final Bookings bookings;
  private final Clinics clinics;
  private final Workforce workforce;

  ScheduleService(Bookings bookings, Clinics clinics, Workforce workforce) {
    this.bookings = bookings;
    this.clinics = clinics;
    this.workforce = workforce;
  }

  private static Empty done(Runnable work) {
    work.run();
    return DONE;
  }

  @Override public void listClinics(Empty q, StreamObserver<app.suture.proto.Clinics> out) { reply(out, () -> app.suture.proto.Clinics.newBuilder().addAllClinics(clinics.all()).build()); }
  @Override public void getClinic(Find q, StreamObserver<ClinicFile> out) { reply(out, () -> clinics.file(q)); }
  @Override public void saveClinic(Clinic q, StreamObserver<Clinic> out) { reply(out, () -> clinics.save(q)); }
  @Override public void addClosedDay(ClosedDay q, StreamObserver<Empty> out) { reply(out, () -> done(() -> clinics.close(q))); }
  @Override public void removeClosedDay(Id q, StreamObserver<Empty> out) { reply(out, () -> done(() -> clinics.reopen(q.getId()))); }
  @Override public void getFlow(Find q, StreamObserver<Flow> out) { reply(out, () -> clinics.flow(q)); }
  @Override public void getPulse(Find q, StreamObserver<Pulse> out) { reply(out, () -> clinics.pulse(q)); }
  @Override public void getLoad(Find q, StreamObserver<Load> out) { reply(out, () -> clinics.load(q)); }

  @Override public void getCalendar(Find q, StreamObserver<Calendar> out) { reply(out, () -> bookings.calendar(q)); }
  @Override public void getMonth(Find q, StreamObserver<Month> out) { reply(out, () -> bookings.month(q)); }
  @Override public void getAppointment(Id q, StreamObserver<Appointment> out) { reply(out, () -> bookings.show(app.suture.common.Problem.id(q.getId(), "appointment"))); }
  @Override public void listForPatient(Id q, StreamObserver<Calendar> out) { reply(out, () -> bookings.forPatient(q.getId())); }
  @Override public void findSlots(SlotRequest q, StreamObserver<Slots> out) { reply(out, () -> bookings.slots(q)); }
  @Override public void book(BookRequest q, StreamObserver<Appointment> out) { reply(out, () -> bookings.book(q)); }
  @Override public void move(MoveRequest q, StreamObserver<Appointment> out) { reply(out, () -> bookings.move(q)); }
  @Override public void setStatus(StatusChange q, StreamObserver<Appointment> out) { reply(out, () -> bookings.status(q)); }
  @Override public void listWaiting(Find q, StreamObserver<Waiting> out) { reply(out, () -> bookings.waiting(q)); }
  @Override public void addWaiting(WaitingRow q, StreamObserver<WaitingRow> out) { reply(out, () -> bookings.addWaiting(q)); }
  @Override public void dropWaiting(Id q, StreamObserver<Empty> out) { reply(out, () -> done(() -> bookings.dropWaiting(q.getId()))); }
  @Override public void fillDay(FillRequest q, StreamObserver<FillPlan> out) { reply(out, () -> bookings.fill(q)); }

  @Override public void listStaff(Find q, StreamObserver<StaffList> out) { reply(out, () -> workforce.list(q)); }
  @Override public void getStaff(Id q, StreamObserver<StaffFile> out) { reply(out, () -> workforce.file(q.getId())); }
  @Override public void saveStaff(StaffMember q, StreamObserver<StaffMember> out) { reply(out, () -> workforce.save(q)); }
  @Override public void getWeek(Find q, StreamObserver<Week> out) { reply(out, () -> workforce.week(q)); }
  @Override public void saveShift(Shift q, StreamObserver<Shift> out) { reply(out, () -> workforce.saveShift(q)); }
  @Override public void dropShift(Id q, StreamObserver<Empty> out) { reply(out, () -> done(() -> workforce.dropShift(q.getId()))); }
  @Override public void publishWeek(Find q, StreamObserver<Published> out) { reply(out, () -> Published.newBuilder().setCount(workforce.publish(q)).build()); }
  @Override public void listTimeOff(Find q, StreamObserver<TimeOffList> out) { reply(out, () -> workforce.timeOff(q)); }
  @Override public void askTimeOff(TimeOff q, StreamObserver<TimeOff> out) { reply(out, () -> workforce.ask(q)); }
  @Override public void decideTimeOff(Decision q, StreamObserver<Empty> out) { reply(out, () -> done(() -> workforce.decide(q))); }
}
