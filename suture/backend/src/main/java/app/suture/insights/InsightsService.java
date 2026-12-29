package app.suture.insights;

import static app.suture.common.Calls.reply;

import app.suture.proto.*;
import io.grpc.stub.StreamObserver;
import org.springframework.grpc.server.service.GrpcService;

/** The door of this service. Each call goes to the part that knows about it. */
@GrpcService
class InsightsService extends InsightsGrpc.InsightsImplBase {
  private final Findings findings;
  private final Answers answers;
  private final Reports reports;

  InsightsService(Findings findings, Answers answers, Reports reports) {
    this.findings = findings;
    this.answers = answers;
    this.reports = reports;
  }

  @Override public void listFindings(Find q, StreamObserver<app.suture.proto.Findings> out) { reply(out, findings::list); }
  @Override public void getFinding(Id q, StreamObserver<Finding> out) { reply(out, () -> findings.show(q.getId())); }
  @Override public void decide(FindingDecision q, StreamObserver<Finding> out) { reply(out, () -> findings.decide(q)); }
  @Override public void lookAgain(Empty q, StreamObserver<app.suture.proto.Findings> out) {
    reply(out, () -> {
      findings.look();
      return findings.list();
    });
  }
  @Override public void listRules(Empty q, StreamObserver<Rules> out) { reply(out, findings::listRules); }
  @Override public void saveRule(Rule q, StreamObserver<Rule> out) { reply(out, () -> findings.save(q)); }

  @Override public void ask(Question q, StreamObserver<Answer> out) { reply(out, () -> answers.ask(q)); }
  @Override public void listQuestions(Empty q, StreamObserver<Questions> out) { reply(out, answers::list); }
  @Override public void getAnswer(Id q, StreamObserver<Answer> out) { reply(out, () -> answers.show(q.getId())); }

  @Override public void listReports(Empty q, StreamObserver<app.suture.proto.Reports> out) { reply(out, () -> app.suture.proto.Reports.newBuilder().addAllRows(reports.list()).build()); }
  @Override public void writeReport(ReportRequest q, StreamObserver<Report> out) { reply(out, () -> reports.write(q)); }
  @Override public void getReport(Id q, StreamObserver<Report> out) { reply(out, () -> reports.show(q.getId())); }
  @Override public void approveReport(Id q, StreamObserver<Report> out) { reply(out, () -> reports.approve(q.getId())); }
  @Override public void dropReport(Id q, StreamObserver<Empty> out) {
    reply(out, () -> {
      reports.drop(q.getId());
      return Empty.getDefaultInstance();
    });
  }
}
