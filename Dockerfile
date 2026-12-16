# 1) 빌드: 타입 검사 + Vite 빌드
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2) 실행: nginx가 정적 파일을 서빙하고 /api는 백엔드로 넘긴다
FROM nginx:1.28-alpine
# 백엔드 주소. docker compose에서는 서비스 이름이 호스트가 된다. 끝에 /를 붙이지 않는다
ENV BACKEND_URL=http://backend:8080
# 컨테이너의 DNS 서버를 NGINX_LOCAL_RESOLVERS로 채운다 (설정 템플릿의 resolver)
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
