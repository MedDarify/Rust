// Source → checks and service tests → SonarQube → images → smoke test → deploy (only when asked).
// Every step runs in Docker, so Jenkins itself needs no Node.js.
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
        CI_NAME = "kerf-ci-${BUILD_NUMBER}"
        BACK_CHECK = "kerf-backend-check:${BUILD_NUMBER}"
        FRONT_CHECK = "kerf-frontend-check:${BUILD_NUMBER}"
        BACKEND_IMAGE = "kerf-backend:${BUILD_NUMBER}"
        FRONTEND_IMAGE = "kerf-frontend:${BUILD_NUMBER}"
        // docker-compose.yml asks for these two, also for a command that does not use them.
        POSTGRES_PASSWORD = 'ci'
        INTERNAL_TOKEN = 'ci-only'
    }

    stages {
        stage('Source') {
            steps {
                script {
                    if (fileExists('/project/Jenkinsfile')) {
                        // The job in ci/jenkins.yaml: the folder on this computer, without .env and build output.
                        sh 'rm -rf kerf && mkdir kerf && tar -C /project --exclude=./.env --exclude=node_modules --exclude=.next --exclude=dist --exclude=./backend/reports --exclude=./frontend/reports --exclude=./backend/coverage --exclude=./frontend/coverage -cf - . | tar -C kerf -xf -'
                    } else {
                        checkout scm
                    }
                    env.APP = fileExists('kerf/docker-compose.yml') ? 'kerf' : '.'
                }
            }
        }

        stage('Check images') {
            parallel {
                stage('Backend') { steps { dir("${env.APP}/backend") { sh 'docker build -q --target check -t $BACK_CHECK .' } } }
                stage('Frontend') { steps { dir("${env.APP}/frontend") { sh 'docker build -q --target check -t $FRONT_CHECK .' } } }
            }
        }

        stage('Checks') {
            parallel {
                stage('Backend checks') {
                    // Contracts, lint, types and unit tests.
                    steps { sh 'docker run --name $CI_NAME-back $BACK_CHECK' }
                    post { always { dir("${env.APP}/backend") { sh 'docker cp $CI_NAME-back:/app/reports . && docker cp $CI_NAME-back:/app/coverage . || true'; junit testResults: 'reports/unit.xml', allowEmptyResults: true } } }
                }
                stage('Frontend checks') {
                    steps { sh 'docker run --name $CI_NAME-front $FRONT_CHECK' }
                    post { always { dir("${env.APP}/frontend") { sh 'docker cp $CI_NAME-front:/app/reports . && docker cp $CI_NAME-front:/app/coverage . || true'; junit testResults: 'reports/unit.xml', allowEmptyResults: true } } }
                }
                stage('Service tests') {
                    steps {
                        // All six services, talking gRPC, on a real PostgreSQL that lives in memory and is thrown away.
                        sh '''
                            docker network create $CI_NAME-net
                            docker run -d --name $CI_NAME-db --network $CI_NAME-net --network-alias db --tmpfs /var/lib/postgresql -e POSTGRES_PASSWORD=ci postgres:18-alpine
                            for i in $(seq 30); do docker exec $CI_NAME-db pg_isready -h 127.0.0.1 -q && break; sleep 1; done
                            docker run --name $CI_NAME-api --network $CI_NAME-net -e DATABASE_URL=postgres://postgres:ci@db:5432/postgres $BACK_CHECK npm run test:coverage
                        '''
                    }
                    post { always { dir("${env.APP}/backend") { sh 'docker cp $CI_NAME-api:/app/reports/api.xml api.xml && docker cp $CI_NAME-api:/app/coverage/services coverage-services || true'; junit testResults: 'api.xml', allowEmptyResults: true } } }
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
                            mkdir -p backend/coverage && rm -rf backend/coverage/services && mv backend/coverage-services backend/coverage/services
                            # The reports name files as the containers saw them.
                            sed -i 's#^SF:\\(/app/\\)\\{0,1\\}#SF:backend/#' backend/coverage/*/lcov.info
                            sed -i 's#^SF:\\(/app/\\)\\{0,1\\}#SF:frontend/#' frontend/coverage/lcov.info
                            SONAR_TOKEN=$(ci/sonar.sh); export SONAR_TOKEN
                            # The files are copied in: this folder belongs to Jenkins, and Docker outside does not see it.
                            docker create --name $CI_NAME-sonar --network "${CI_NETWORK:-kerf_default}" -e SONAR_HOST_URL=$SONAR_URL -e SONAR_TOKEN sonarsource/sonar-scanner-cli:12 \
                                -Dsonar.projectVersion=$BUILD_NUMBER -Dsonar.scm.disabled=true -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=300 >/dev/null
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
                    echo "The report: http://localhost:${env.SONAR_PORT ?: '9000'}/dashboard?id=kerf"
                }
            }
        }

        stage('Images') {
            steps {
                dir(env.APP) {
                    script {
                        def build = 'RELEASE=kerf-$BUILD_NUMBER docker compose'
                        // Only a version that goes live reports to NestJS Observe, so only that one gets the keys.
                        if (params.DEPLOY) {
                            withCredentials([file(credentialsId: 'kerf-env', variable: 'ENV_FILE')]) { sh build + ' --env-file "$ENV_FILE" build identity web' }
                        } else {
                            sh build + ' build identity web'
                        }
                    }
                }
            }
        }

        stage('Smoke test') {
            steps {
                dir(env.APP) {
                    // The whole app once more under another name, on free ports and with empty databases.
                    sh '''
                        export DEMO_PASSWORD=smoke-test-only DB_PORT=0 API_PORT=0 APP_PORT=0 JAEGER_PORT=0
                        docker compose -p $CI_NAME up -d --no-build db identity production supply sales agents gateway web
                        docker compose -p $CI_NAME exec -T gateway node --input-type=module - < ci/smoke.mjs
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
                    withCredentials([file(credentialsId: 'kerf-env', variable: 'ENV_FILE')]) {
                        // The database keeps running as it is. Only the services and the web app are replaced.
                        sh '''
                            unset POSTGRES_PASSWORD INTERNAL_TOKEN
                            docker compose -p kerf --env-file "$ENV_FILE" up -d --no-build --no-deps identity production supply sales agents gateway web
                            docker tag $BACKEND_IMAGE kerf-backend:latest
                            docker tag $FRONTEND_IMAGE kerf-frontend:latest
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
                docker rm -fv $CI_NAME-back $CI_NAME-front $CI_NAME-api $CI_NAME-db $CI_NAME-sonar >/dev/null 2>&1 || true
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
