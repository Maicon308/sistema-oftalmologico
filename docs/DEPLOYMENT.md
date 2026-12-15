# Implantação

## Desenvolvimento

`Iniciar-Iris.bat` executa `scripts/start-dev.ps1`, prepara dependências, inicia backend em `127.0.0.1:8017` e frontend em `127.0.0.1:5173` e abre o navegador após verificar a comunicação entre os serviços. Ele conserva `.env` existente, reutiliza serviços Íris já ativos e recusa portas ocupadas por outros serviços. As dependências são conferidas por hash dos arquivos de versões, evitando reinstalação em toda abertura.

`Parar-Iris.bat` executa `scripts/stop-dev.ps1`, que só encerra os PIDs registrados e seus processos filhos se a data de início ainda corresponder, evitando atingir processos que reutilizaram o mesmo PID. Serviços iniciados manualmente antes do primeiro uso do `.bat` não são registrados retroativamente pelo iniciador.

O Compose entregue também é local. Não é uma configuração pronta para internet: fixa o modo de demonstração e publica apenas a porta 8080 no loopback. Docker não estava disponível na máquina de implementação; os containers precisam ser construídos e validados no ambiente de destino.

## Criar acesso próprio

Após configurar o ambiente:

```powershell
.\.venv\Scripts\python.exe backend\manage.py createsuperuser
```

Abra `http://127.0.0.1:8017/admin/`. Crie uma `Clinic`, um usuário Django e um `Membership` que associe esse usuário à clínica com o papel `doctor`, `reception` ou `admin`. Um superusuário sem Membership não acessa os dados pelo frontend. Use credenciais próprias; não existem senhas de produção predefinidas.

Para um ambiente limpo, use um banco novo. Não reutilize o banco de demonstração para dados de pacientes reais.

## Configuração de produção

Prepare uma implantação própria a partir dos Dockerfiles e não exponha o Compose de demonstração. Antes de liberar acesso clínico:

1. Utilize PostgreSQL, credenciais exclusivas e volumes privados. Configure `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST` e `POSTGRES_PORT`.
2. Defina `DJANGO_DEBUG=false`, `DEMO_MODE=false`, uma `DJANGO_SECRET_KEY` aleatória com pelo menos 50 caracteres, `DJANGO_ALLOWED_HOSTS` com o domínio real e `CSRF_TRUSTED_ORIGINS=https://dominio-real`.
3. Configure TLS no proxy e o encaminhamento confiável de HTTPS. O Django força HTTPS em produção. Caso TLS termine em um proxy, configure `SECURE_PROXY_SSL_HEADER` **somente** com proxy confiável que substitua o header; não aceite headers arbitrários enviados pelo cliente. A configuração Nginx entregue é para HTTP local e não faz essa configuração de produção automaticamente.
4. Execute migrações e `collectstatic` antes de iniciar Gunicorn. Não execute `seed_demo`.
5. Não publique o volume de imagens em um servidor estático: `/api/exams/{id}/image/` deve continuar sendo a única via de acesso.
6. Implante backups cifrados de banco e imagens, teste restauração, controle acesso de operadores e defina retenção de dados. A aplicação não entrega backup automático nem criptografia em repouso.
7. Provisione rate limiting compartilhado no proxy/cache para múltiplos workers. O limitador padrão DRF usa cache local e não substitui controle distribuído, MFA ou monitoramento de abuso.
8. Revise os requisitos clínicos e regulatórios, faça teste de segurança independente e valide o fluxo com a médica. Esta versão não possui certificação SBIS/CFM nem emissão digital homologada.

Validação de configuração Django, em ambiente devidamente preparado:

```sh
python backend/manage.py check --deploy
```

## Configurar copiloto

No `.env` do **servidor**:

```dotenv
OPENAI_API_KEY=defina-no-gerenciador-de-segredos
OPENAI_MODEL=gpt-6.3-astra
OPENAI_TRANSCRIPTION_MODEL=gpt-transcribe
```

Os nomes são configuráveis e devem ser conferidos com os modelos disponíveis na conta. Reinicie a API após alterar variáveis. A interface passa a indicar **Configurado**, o que representa a presença da chave, não um teste de conectividade ou saldo.

O código segue a [Responses API](https://developers.openai.com/api/docs/quickstart), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) e a [API de transcrição](https://developers.openai.com/api/docs/guides/speech-to-text). A ativação depende da conta e da política de dados da clínica. A integração não foi chamada com credenciais reais nesta entrega; há testes com respostas simuladas para sucesso, recusas e respostas incompletas.

O consentimento na interface é obrigatório e o backend o verifica novamente. A API aceita até 15.000 caracteres de notas ou 10 MB de áudio e limita requisições por usuário. O rascunho usa apenas informações fornecidas; nenhuma sugestão de diagnóstico ou conduta é aplicada automaticamente.

## Próximas integrações

| Integração | Insumos concretos para a próxima etapa |
| --- | --- |
| DICOM / aparelhos | Fabricantes/modelos, exemplos anonimizados, interface de exportação e servidor PACS/DICOMweb |
| ICP-Brasil | Provedor de assinatura escolhido, ambiente de homologação, certificado e fluxo de validação |
| WhatsApp | Conta Business, número habilitado, app oficial, tokens no servidor, templates aprovados e webhook |
| TISS | Operadoras atendidas, versão de esquema exigida, dados do prestador, tabelas e cenários de glosa |
| Telemedicina | LiveKit/infraestrutura de mídia, domínio TLS, política de gravação e consentimento |
| NFS-e / pagamentos | Município/provedor fiscal, credenciamento e gateway de pagamento escolhido |

Esses conectores ainda não estão implementados; seus cartões servem para mostrar o estado do produto com transparência. Preencher uma variável não os ativa automaticamente.
