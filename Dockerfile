# syntax=docker/dockerfile:1

# Base images are pinned to a digest as well as a tag: the tag says what it is, the digest makes a rebuild use exactly
# the image CI scanned. Dependabot proposes a new digest when the tag moves (for example a security rebuild).

# ---- UI stage --------------------------------------------------------------
# Builds the React app; its static files are copied into the jar below, so one image serves UI and API from one origin.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS ui
WORKDIR /ui
# Lockfile first so the package layer is cached until dependencies change.
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- build stage -----------------------------------------------------------
FROM eclipse-temurin:25-jdk@sha256:a3004be8af9de358fb952d3535a3c3475d16d32430b9dff29f91a6fb8f9c8677 AS build
WORKDIR /workspace

# Wrapper and pom first so the dependency layer is cached until they change.
COPY mvnw pom.xml ./
COPY .mvn .mvn
# Guard against CRLF checkouts on Windows breaking the shell script.
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw
# Without unzip, mvnw silently downloads the .tar.gz instead of the .zip, which fails the wrapper's
# distributionSha256Sum check (the checksum is for the .zip, the only format mvnw.cmd accepts).
RUN apt-get update \
 && apt-get install -y --no-install-recommends unzip \
 && rm -rf /var/lib/apt/lists/*
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q dependency:go-offline || true

COPY src src
# Spring Boot serves classpath:/static; the UI lands there inside the jar.
COPY --from=ui /ui/dist src/main/resources/static
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -DskipTests package \
 && java -Djarmode=tools -jar target/*.jar extract --layers --destination /workspace/layers

# ---- runtime stage ---------------------------------------------------------
FROM eclipse-temurin:25-jre-alpine@sha256:69c2a26e9894016e274c880fa542956d005b3755f84db765145185e87405bd89
# Alpine publishes security fixes (busybox, openssl, ...) before the base image is rebuilt with them, and the image
# scan in CI fails on any fixed HIGH or CRITICAL package. Apply them here; the pinned digest still fixes the JRE itself.
RUN apk upgrade --no-cache \
 && addgroup -S app && adduser -S -G app -h /app app
WORKDIR /app

# Layered jar: rarely-changing layers first for better image caching.
COPY --from=build --chown=app:app /workspace/layers/dependencies/ ./
COPY --from=build --chown=app:app /workspace/layers/spring-boot-loader/ ./
COPY --from=build --chown=app:app /workspace/layers/snapshot-dependencies/ ./
COPY --from=build --chown=app:app /workspace/layers/application/ ./

USER app
ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_OPTS="-XX:MaxRAMPercentage=75"
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health | grep -q '"status":"UP"' || exit 1

# exec so the JVM is PID 1 and receives SIGTERM (graceful shutdown).
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/*.jar"]
