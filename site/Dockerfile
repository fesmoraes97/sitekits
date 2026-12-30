# Site público: só o nginx servindo as páginas prontas que o painel gera em /dados/site.
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY seguranca.inc /etc/nginx/conf.d/seguranca.inc
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=2s CMD wget -q -O /dev/null http://127.0.0.1:8081/ || exit 1
