# syntax=docker/dockerfile:1
FROM maven:3-eclipse-temurin-21 AS deps
WORKDIR /app
COPY pom.xml ./
# Everything the build and the tests need, in a layer that only changes with pom.xml.
RUN mvn -q -B dependency:copy-dependencies -DoutputDirectory=/libs && mvn -q -B dependency:resolve-plugins >/dev/null

FROM deps AS source
COPY src ./src
RUN mvn -q -B package -DskipTests

# Code style, unit tests and the tests of all services on a real Postgres. Jenkins builds this stage and runs it.
FROM source AS check
CMD ["mvn", "-B", "-ntp", "spotless:check", "verify"]

FROM eclipse-temurin:21-jre AS layers
WORKDIR /app
COPY --from=source /app/target/suture.jar /tmp/
RUN java -Djarmode=tools -jar /tmp/suture.jar extract --force --destination .
# One trial start writes an archive of the loaded classes. Every service then starts faster and shares it in memory.
RUN SERVICE=gateway java -XX:ArchiveClassesAtExit=suture.jsa -Dspring.context.exit=onRefresh -jar suture.jar >/dev/null

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 suture
WORKDIR /app
COPY --from=layers /app ./
USER suture
# Small on purpose: eight of these run on one computer. "Xshare:auto" goes on without the archive when it does not fit.
ENV JAVA_TOOL_OPTIONS="-Xmx160m -XX:MaxDirectMemorySize=64m -XX:MaxMetaspaceSize=192m -XX:ReservedCodeCacheSize=64m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xss512k -Xshare:auto -XX:SharedArchiveFile=/app/suture.jsa" \
    MALLOC_ARENA_MAX=2 PORT=8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=120s --start-interval=2s CMD ["sh", "-c", "curl -sf http://127.0.0.1:$PORT/actuator/health >/dev/null"]
# SERVICE says which one it is: identity, care, schedule, billing, insights, gateway or monitor.
ENTRYPOINT ["java", "-jar", "suture.jar"]
