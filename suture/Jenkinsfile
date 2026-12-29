// Source → checks and service tests → SonarQube → images → smoke test → deploy (only when asked).
// Every step runs in Docker, so Jenkins itself needs no Java 21 project setup, no Maven and no Node.js.
pipeline {
    agent any

    parameters {
        booleanParam(name: 'SONAR', defaultValue: true, description: 'Look at the code with SonarQube. Its gate can stop the build.')
        booleanParam(name: 'DEPLOY', defaultValue: false, description: 'Also start the new version on this computer.')
    }

    options {
        timestamps()
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timeout(time: 40, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    environment {
        CI_NAME = "suture-ci-${BUILD_NUMBER}"
        BACK_CHECK = "suture-backend-check:${BUILD_NUMBER}"
        FRONT_CHECK = "suture-frontend-check:${BUILD_NUMBER}"
        BACKEND_IMAGE = "suture-backend:${BUILD_NUMBER}"
        FRONTEND_IMAGE = "suture-frontend:${BUILD_NUMBER}"
        // docker-compose.yml asks for these, also for a command that does not use them.
        POSTGRES_PASSWORD = 'ci'
        INTERNAL_TOKEN = 'ci-only'
        MONITOR_PASSWORD = 'ci-only'
    }

    stages {
        stage('Source') {
            steps {
                script {
                    if (fileExists('/project/Jenkinsfile')) {
                        // The job in ci/jenkins.yaml: the folder on this computer, without .env and build output.
                        sh 'rm -rf suture && mkdir suture && tar -C /project --exclude=./.env --exclude=node_modules --exclude=.next --exclude=./backend/target --exclude=./frontend/reports --exclude=./frontend/coverage -cf - . | tar -C suture -xf -'
                    } else {
                        checkout scm
                    }
                    env.APP = fileExists('suture/docker-compose.yml') ? 'suture' : '.'
                }
            }
        }

        stage('Check images') {
            parallel {
                stage('Backend') { steps { dir("${env.APP}/backend") { sh 'docker build --progress=plain --target check -t $BACK_CHECK .' } } }
                stage('Frontend') { steps { dir("${env.APP}/frontend") { sh 'docker build --progress=plain --target check -t $FRONT_CHECK .' } } }
            }
        }

        stage('Checks') {
            parallel {
                stage('Backend checks') {
                    steps {
                        // Code style, unit tests, and all six services talking gRPC on a Postgres that lives in memory and is thrown away.
                        sh '''
                            docker network create $CI_NAME-net
                            docker run -d --name $CI_NAME-db --network $CI_NAME-net --network-alias db --tmpfs /var/lib/postgresql -e POSTGRES_USER=suture -e POSTGRES_PASSWORD=suture postgres:18-alpine
                            for i in $(seq 30); do docker exec $CI_NAME-db pg_isready -h 127.0.0.1 -q && break; sleep 1; done
                            docker run --name $CI_NAME-back --network $CI_NAME-net -e TEST_DATABASE=db:5432 $BACK_CHECK
                        '''
                    }
                    post {
                        always {
                            dir("${env.APP}/backend") {
                                sh 'rm -rf target && docker cp -q $CI_NAME-back:/app/target . && docker cp -q $CI_NAME-back:/libs target/libs || true'
                                junit testResults: 'target/surefire-reports/*.xml', allowEmptyResults: true
                            }
                        }
                    }
                }
                stage('Frontend checks') {
                    steps { sh 'docker run --name $CI_NAME-front $FRONT_CHECK' }
                    post { always { dir("${env.APP}/frontend") { sh 'docker cp $CI_NAME-front:/app/reports . && docker cp $CI_NAME-front:/app/coverage . || true'; junit testResults: 'reports/unit.xml', allowEmptyResults: true } } }
                }
            }
        }

        stage('SonarQube') {
            when { expression { params.SONAR } }
            environment { SONAR_URL = 'http://sonarqube:9000'; TOKEN_NAME = "build-${BUILD_NUMBER}" }
            steps {
                dir(env.APP) {
                    withCredentials([usernamePassword(credentialsId: 'sonar-admin', usernameVariable: 'SONAR_USER', passwordVariable: 'SONAR_PASSWORD')]) {
                        sh '''
                            set +x
                            # The report names files as the container saw them.
                            sed -i 's#^SF:\\(/app/\\)\\{0,1\\}#SF:frontend/#' frontend/coverage/lcov.info
                            SONAR_TOKEN=$(ci/sonar.sh); export SONAR_TOKEN
                            # The files are copied in: this folder belongs to Jenkins, and Docker outside does not see it.
                            # Limits, because the app, Jenkins and SonarQube run beside it: without them Docker's 8 GB ran out once.
                            docker create --name $CI_NAME-sonar --network "${CI_NETWORK:-suture_default}" -e SONAR_HOST_URL=$SONAR_URL -e SONAR_TOKEN -e SONAR_SCANNER_JAVA_OPTS=-Xmx512m sonarsource/sonar-scanner-cli:12 \
                                -Dsonar.projectVersion=$BUILD_NUMBER -Dsonar.javascript.node.maxspace=768 -Dsonar.scm.disabled=true -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=300 >/dev/null
                            docker cp -q . $CI_NAME-sonar:/usr/src
                            # A red gate ends the scanner with an error, and with it this stage.
                            docker start -a $CI_NAME-sonar
                        '''
                    }
                }
            }
            post {
                always {
                    dir(env.APP) {
                        withCredentials([usernamePassword(credentialsId: 'sonar-admin', usernameVariable: 'SONAR_USER', passwordVariable: 'SONAR_PASSWORD')]) { sh 'set +x; ci/sonar.sh drop || true' }
                    }
                    echo "The report: http://localhost:${env.SONAR_PORT ?: '9001'}/dashboard?id=suture"
                }
            }
        }

        stage('Images') {
            steps { dir(env.APP) { sh 'docker compose build identity && docker compose build web' } }
        }

        stage('Smoke test') {
            steps {
                dir(env.APP) {
                    // The whole app once more under another name, on free ports, with empty databases and a smaller sample.
                    sh '''
                        export DEMO_PASSWORD=smoke-test-only DEMO_MONTHS=3 TRACES=false MONITOR=false DB_PORT=0 API_PORT=0 APP_PORT=0
                        docker compose -p $CI_NAME up -d --no-build db identity care schedule billing insights gateway web
                        docker compose -p $CI_NAME exec -T -e DEMO_PASSWORD web node --input-type=module - < ci/smoke.mjs
                    '''
                }
            }
            post {
                failure { dir(env.APP) { sh 'docker compose -p $CI_NAME logs --tail 40 || true' } }
                always { dir(env.APP) { sh 'docker compose -p $CI_NAME down -v --remove-orphans || true' } }
            }
        }

        stage('Deploy') {
            when { expression { params.DEPLOY } }
            steps {
                dir(env.APP) {
                    withCredentials([file(credentialsId: 'suture-env', variable: 'ENV_FILE')]) {
                        // A database that runs keeps running as it is. Only what this build made is replaced.
                        sh '''
                            unset POSTGRES_PASSWORD INTERNAL_TOKEN MONITOR_PASSWORD
                            docker compose -p suture --env-file "$ENV_FILE" up -d --no-build --no-recreate db jaeger
                            docker compose -p suture --env-file "$ENV_FILE" up -d --no-build --no-deps --wait identity care schedule billing insights gateway monitor web
                            docker tag $BACKEND_IMAGE suture-backend:latest
                            docker tag $FRONTEND_IMAGE suture-frontend:latest
                        '''
                    }
                }
            }
        }
    }

    post {
        always {
            // Only what this build made.
            sh '''
                docker rm -fv $CI_NAME-back $CI_NAME-front $CI_NAME-db $CI_NAME-sonar >/dev/null 2>&1 || true
                docker network rm $CI_NAME-net >/dev/null 2>&1 || true
                docker image rm $BACK_CHECK $FRONT_CHECK >/dev/null 2>&1 || true
            '''
            script {
                // A version that runs keeps its image, so an older one can be started again.
                if (!params.DEPLOY) sh 'docker image rm $BACKEND_IMAGE $FRONTEND_IMAGE >/dev/null 2>&1 || true'
            }
        }
    }
}
