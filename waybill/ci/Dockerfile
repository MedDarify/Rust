# Jenkins with the Docker command line, so the pipeline can build and run containers.
FROM docker:29-cli AS docker

FROM jenkins/jenkins:lts-jdk21
COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker /usr/local/libexec/docker/cli-plugins /usr/local/libexec/docker/cli-plugins
COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt
# The setup lives in a file, so there is nothing to click on the first start.
COPY jenkins.yaml /usr/share/jenkins/jenkins.yaml
ENV CASC_JENKINS_CONFIG=/usr/share/jenkins/jenkins.yaml \
    JAVA_OPTS="-Djenkins.install.runSetupWizard=false -Xmx640m"
COPY --chmod=755 start.sh /usr/local/bin/start.sh
USER jenkins
ENTRYPOINT ["/usr/local/bin/start.sh"]
