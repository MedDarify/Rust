#!/bin/sh
# Jenkins can run anything on this computer's Docker, so it never starts with a weak sign-in.
if [ "${#JENKINS_PASSWORD}" -lt 8 ] || [ "$JENKINS_PASSWORD" = "change-me" ]; then
    echo "Set JENKINS_PASSWORD in .env to at least 8 characters, then start Jenkins again." >&2
    exit 1
fi
exec /usr/bin/tini -- /usr/local/bin/jenkins.sh "$@"
