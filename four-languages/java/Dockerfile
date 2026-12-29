FROM maven:3-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B package -DskipTests

FROM eclipse-temurin:21-jre AS layers
WORKDIR /app
COPY --from=build /app/target/visits.jar /tmp/
RUN java -Djarmode=tools -jar /tmp/visits.jar extract --force --destination .
# One trial start writes an archive of the loaded classes, so that the next starts are faster.
RUN DATABASE_URL=jdbc:postgresql://nowhere/shop java -XX:ArchiveClassesAtExit=visits.jsa -Dspring.context.exit=onRefresh \
    -Dspring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false -Dspring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect -jar visits.jar

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 app
WORKDIR /app
COPY --from=layers /app ./
USER app
CMD ["java", "-XX:SharedArchiveFile=visits.jsa", "-jar", "visits.jar"]
