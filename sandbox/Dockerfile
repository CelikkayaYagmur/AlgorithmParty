# Sandbox image for running player code. The worker starts one throwaway
# container per submission with no network and tight resource limits
# (see server/src/judge/sandbox.ts). Build: docker build -t algoparty-sandbox sandbox
FROM alpine:3.22

RUN apk add --no-cache python3 g++

COPY runner.py /opt/runner.py

# The runner starts as root only so it can drop each player program to the
# unprivileged "nobody" user (65534). The container gets no other capabilities.
ENTRYPOINT ["python3", "-I", "/opt/runner.py"]
