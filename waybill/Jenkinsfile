// Source → checks and service tests → SonarQube → images → smoke test → deploy (only when asked).
// Every step runs in Docker, so Jenkins itself needs no Go and no Node.js.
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
        CI_NAME = "waybill-ci-${BUILD_NUMBER}"
        BACK_CHECK = "waybill-backend-check:${BUILD_NUMBER}"
        FRONT_CHECK = "waybill-frontend-check:${BUILD_NUMBER}"
        BACKEND_IMAGE = "waybill-backend:${BUILD_NUMBER}"
        FRONTEND_IMAGE = "waybill-frontend:${BUILD_NUMBER}"
        // docker-compose.yml asks for these, also for a command that does not use them.
        POSTGRES_PASSWORD = 'ci'
        RABBITMQ_PASSWORD = 'ci'
    }

    stages {
        stage('Source') {
            steps {
                script {
                    if (fileExists('/project/Jenkinsfile')) {
                        // The job in ci/jenkins.yaml: the folder on this computer, without .env and build output.
                        sh 'rm -rf waybill && mkdir waybill && tar -C /project --exclude=./.env --exclude=node_modules --exclude=.next --exclude=./backend/bin --exclude=./backend/reports --exclude=./frontend/reports --exclude=./frontend/coverage -cf - . | tar -C waybill -xf -'
                    } else {
                        checkout scm
                    }
                    env.APP = fileExists('waybill/docker-compose.yml') ? 'waybill' : '.'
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
                        // Unit tests, and all six services talking over a RabbitMQ, on a Postgres that lives in memory. Both are thrown away.
                        // The two volumes keep what Go downloaded and compiled, so the next build is quicker.
                        sh '''
                            docker network create $CI_NAME-net
                            docker run -d --name $CI_NAME-db --network $CI_NAME-net --network-alias db --memory 512m --tmpfs /var/lib/postgresql -e POSTGRES_PASSWORD=ci postgres:18-alpine
                            docker run -d --name $CI_NAME-mq --network $CI_NAME-net --network-alias rabbitmq --hostname rabbitmq --memory 512m -e RABBITMQ_DEFAULT_USER=ci -e RABBITMQ_DEFAULT_PASS=ci rabbitmq:4.2-management-alpine
                            for i in $(seq 30); do docker exec $CI_NAME-db pg_isready -h 127.0.0.1 -q && break; sleep 1; done
                            for i in $(seq 40); do docker exec $CI_NAME-mq rabbitmq-diagnostics -q check_port_connectivity >/dev/null 2>&1 && break; sleep 1; done
                            docker create --name $CI_NAME-back --network $CI_NAME-net -v waybill-ci-go:/go/pkg/mod -v waybill-ci-build:/root/.cache/go-build \
                                -e TEST_DATABASE='postgres://postgres:ci@db:5432/postgres?sslmode=disable' -e TEST_RABBITMQ=amqp://ci:ci@rabbitmq:5672/ $BACK_CHECK
                            # One test compares the types of the web app with the back end.
                            docker cp -q $APP/frontend $CI_NAME-back:/frontend
                            docker start -a $CI_NAME-back
                        '''
                    }
                    post {
                        always {
                            dir("${env.APP}/backend") {
                                sh 'rm -rf reports && docker cp -q $CI_NAME-back:/src/reports . || true'
                                junit testResults: 'reports/unit.xml', allowEmptyResults: true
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
                            # The reports name files as the containers saw them, and Go names them after its module.
                            sed -i 's#^waybill/#backend/#' backend/reports/coverage.out
                            sed -i 's#"Package":"waybill/#"Package":"backend/#' backend/reports/tests.json
                            sed -i 's#^SF:\\(/app/\\)\\{0,1\\}#SF:frontend/#' frontend/coverage/lcov.info
                            SONAR_TOKEN=$(ci/sonar.sh); export SONAR_TOKEN
                            # The files are copied in: this folder belongs to Jenkins, and Docker outside does not see it.
                            # Limits, because the app, Jenkins and SonarQube run beside it: without them Docker's 8 GB ran out once.
                            docker create --name $CI_NAME-sonar --network "${CI_NETWORK:-waybill_default}" -e SONAR_HOST_URL=$SONAR_URL -e SONAR_TOKEN -e SONAR_SCANNER_JAVA_OPTS=-Xmx512m sonarsource/sonar-scanner-cli:12 \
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
                    echo "The report: http://localhost:${env.SONAR_PORT ?: '9002'}/dashboard?id=waybill"
                }
            }
        }

        stage('Images') {
            steps { dir(env.APP) { sh 'docker compose build identity && docker compose build web' } }
        }

        stage('Smoke test') {
            steps {
                dir(env.APP) {
                    // The whole app once more under another name, on free ports, with empty databases and the sample company.
                    sh '''
                        export SAMPLE_COMPANY=true SAMPLE_PASSWORD=smoke-test-only OTLP_ENDPOINT= DB_PORT=0 API_PORT=0 APP_PORT=0 RABBITMQ_PORT=0 RABBITMQ_PAGE_PORT=0
                        docker compose -p $CI_NAME up -d --no-build db rabbitmq identity freight fleet desk agents gateway web
                        docker compose -p $CI_NAME exec -T -e SAMPLE_PASSWORD web node --input-type=module - < ci/smoke.mjs
                    '''
                }
            }
            post {
                failure { dir(env.APP) { sh 'docker compose -p $CI_NAME logs --tail 40 || true' } }
                // Last of all, so the lines above still find the containers.
                cleanup { dir(env.APP) { sh 'docker compose -p $CI_NAME down -v --remove-orphans || true' } }
            }
        }

        stage('Deploy') {
            when { expression { params.DEPLOY } }
            steps {
                dir(env.APP) {
                    withCredentials([file(credentialsId: 'waybill-env', variable: 'ENV_FILE')]) {
                        // A database and a RabbitMQ that run keep running as they are. Only what this build made is replaced.
                        sh '''
                            unset POSTGRES_PASSWORD RABBITMQ_PASSWORD
                            docker compose -p waybill --env-file "$ENV_FILE" up -d --no-build --no-recreate --wait db rabbitmq jaeger
                            docker compose -p waybill --env-file "$ENV_FILE" up -d --no-build --no-deps --wait identity freight fleet desk agents gateway web
                            docker tag $BACKEND_IMAGE waybill-backend:latest
                            docker tag $FRONTEND_IMAGE waybill-frontend:latest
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
                docker rm -fv $CI_NAME-back $CI_NAME-front $CI_NAME-db $CI_NAME-mq $CI_NAME-sonar >/dev/null 2>&1 || true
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
