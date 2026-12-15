FROM node:22-bookworm-slim AS node-runtime

FROM python:3.14-slim AS api

COPY --from=node-runtime /usr/local/ /usr/local/

WORKDIR /workspace

COPY requirements.txt package.json ./
RUN python -m pip install --no-cache-dir -r requirements.txt \
    && npm install --no-audit --no-fund

COPY . .

EXPOSE 8000 8001

CMD ["npm", "run", "startwcontainer"]

FROM node:22-bookworm-slim AS mobile-web

WORKDIR /workspace/mobile

COPY mobile/package.json ./
RUN npm install --no-audit --no-fund

COPY mobile/ ./
COPY locales/ ../locales/

ENV EXPO_PUBLIC_API_URL=http://localhost:8000

EXPOSE 8081

CMD ["npm", "run", "web", "--", "--host", "lan", "--port", "8081"]

FROM node:22-bookworm-slim AS mobile-android

ENV ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 \
    PATH=/opt/android-sdk/cmdline-tools/latest/bin:/opt/android-sdk/platform-tools:/usr/lib/jvm/java-17-openjdk-amd64/bin:${PATH}

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl openjdk-17-jdk-headless unzip \
    && rm -rf /var/lib/apt/lists/*

RUN mkdir -p "${ANDROID_HOME}/cmdline-tools" \
    && curl -fsSL "https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip" -o /tmp/android-tools.zip \
    && mkdir -p /tmp/android-tools \
    && unzip -q /tmp/android-tools.zip -d /tmp/android-tools \
    && mv /tmp/android-tools/cmdline-tools "${ANDROID_HOME}/cmdline-tools/latest" \
    && rm -rf /tmp/android-tools /tmp/android-tools.zip \
    && yes | sdkmanager --licenses >/dev/null \
    && sdkmanager --channel=3 \
        "build-tools;37.0.0" \
        "cmake;4.1.2" \
        "ndk;27.1.12297006" \
        "platform-tools" \
        "platforms;android-37.0"

WORKDIR /workspace/mobile

COPY mobile/package.json mobile/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY mobile/ ./
COPY locales/ ../locales/

CMD ["npm", "run", "android:apk:debug"]
