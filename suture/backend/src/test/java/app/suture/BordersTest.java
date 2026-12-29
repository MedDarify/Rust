package app.suture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.importer.ImportOption.DoNotIncludeTests;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

/** All services live in one jar. These rules keep them apart, as if they were not. */
@AnalyzeClasses(packages = "app.suture", importOptions = DoNotIncludeTests.class)
class BordersTest {
  private static final String[] SERVICES = {"app.suture.identity..", "app.suture.care..", "app.suture.schedule..", "app.suture.billing..", "app.suture.insights..", "app.suture.gateway..", "app.suture.monitor.."};

  @ArchTest
  static final ArchRule servicesMeetOnlyOverGrpc = slices().matching("app.suture.(identity|care|schedule|billing|insights|gateway|monitor)..").should().notDependOnEachOther();

  @ArchTest
  static final ArchRule theCoreKnowsNobody = noClasses().that().resideInAPackage("app.suture.core..").should().dependOnClassesThat().resideOutsideOfPackages("app.suture.core..", "java..");

  @ArchTest
  static final ArchRule sharedCodeKnowsNoService = noClasses().that().resideInAnyPackage("app.suture.common..", "app.suture.demo..").should().dependOnClassesThat().resideInAnyPackage(SERVICES);

  @ArchTest
  static final ArchRule theGatewayHasNoDatabase = noClasses().that().resideInAPackage("app.suture.gateway..").should().dependOnClassesThat().resideInAnyPackage("org.springframework.jdbc..", "jakarta.persistence..");
}
