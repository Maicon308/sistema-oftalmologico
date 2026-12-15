# Íris · Oftalmologia

**Um novo olhar para sua prática clínica.**

Sistema web em português para organizar o consultório e acompanhar a jornada oftalmológica, com identidade visual própria, interface responsiva e banco de dados persistente. O nome da clínica e os dados da médica podem ser alterados em **Configurações → Meu consultório**.

Esta é a **versão inicial funcional 0.1**, com demonstração local e dados fictícios. As integrações externas e os requisitos para operação clínica estão discriminados na [matriz de funcionalidades](docs/FEATURES.md). O repositório não contém dados reais, senhas, arquivos de pacientes ou chaves de API.

## O que já funciona

- **Visão geral:** indicadores calculados no banco, agenda do dia, próximos atendimentos, recebimentos e pendências.
- **Agenda:** agendar, remarcar, cancelar, registrar chegada, iniciar e concluir atendimentos, com verificação de sobreposição de horários.
- **Pacientes:** cadastro, edição, busca, convênio, origem, autorização de contato e contexto clínico.
- **Cockpit clínico:** anamnese, exame, avaliação e conduta, roteiros por subespecialidade, alergias, medicamentos, histórico e evoluções finalizadas imutáveis.
- **Refração:** campos OD/OE, esférico, cilindro, eixo, adição, prisma, base, DNP e acuidade; transposição cilíndrica; comparação do histórico de cinco anos.
- **PIO e desenho:** evolução das medidas registradas e desenho vetorial do fundo de olho com mouse, toque ou caneta.
- **Exames:** importação PNG/JPEG/WebP, imagens com acesso autenticado, laudos internos e comparação do mesmo paciente/modalidade/olho com zoom, brilho e rotação sincronizados.
- **Prescrições:** rascunhos ópticos, de lentes de contato e medicamentos; visualização e impressão/PDF pelo navegador com identificação de rascunho.
- **Cirurgias:** planejamento por hospital e olho, equipe, checklist, dados da LIO e registro de resultados refrativos.
- **Financeiro:** recebíveis, repasses, glosas, baixa de pagamentos e exportação CSV com proteção contra fórmulas em planilhas.
- **Relacionamento:** fila de retornos, pós-operatório e revisão de lentes, rascunhos de mensagem e registro manual do contato.
- **Acesso:** sessão com CSRF, três perfis, isolamento por clínica, trilha de auditoria e revisões de registros clínicos.
- **Copiloto opcional:** ditado/transcrição e organização de notas pela API OpenAI, mediante configuração, consentimento e revisão. Não grava nem finaliza prontuários sozinho.

## Tecnologias

A base acompanha os projetos Barbearia e ERP do proprietário: **React, TypeScript, Django e Django REST Framework**. O frontend utiliza **Vite** e ícones Lucide. SQLite permite começar localmente; PostgreSQL é suportado para implantação. Há Docker, Nginx, testes automatizados e GitHub Actions.

## Executar no Windows

Pré-requisitos: Python 3.13 e Node.js 24 LTS (ou versão compatível com Vite 7). Dê dois cliques em **`Iniciar-Iris.bat`**, na raiz do projeto. Ele prepara o ambiente, aguarda os serviços ficarem prontos e abre o navegador automaticamente.

Se o sistema já estiver em execução, o iniciador reutiliza os serviços. As dependências são reinstaladas apenas quando necessário. Não é preciso manter uma janela de terminal aberta.

Também é possível iniciar pelo PowerShell, dentro da pasta do projeto:

```powershell
.\scripts\start-dev.ps1
```

Abra **http://127.0.0.1:5173** e clique em **Explorar demonstração**. O backend usa a porta **8017**, para evitar os serviços dos outros projetos. O script usa processos ocultos e salva os logs em `.runtime/`.

Para encerrar, dê dois cliques em **`Parar-Iris.bat`** ou execute:

```powershell
.\scripts\stop-dev.ps1
```

O iniciador não encerra processos de outros serviços nem sobrescreve `.env`. Os arquivos `.bat` liberam a execução dos scripts apenas no processo PowerShell iniciado por eles, sem alterar permanentemente a política do computador. Se uma política corporativa impedir a execução, utilize os comandos manuais abaixo.

### Inicialização manual

```powershell
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe backend\manage.py migrate
.\.venv\Scripts\python.exe backend\manage.py seed_demo
```

Em um terminal:

```powershell
.\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8017
```

Em outro:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

`seed_demo` é idempotente: não substitui registros existentes. O acesso de demonstração só é habilitado quando **DJANGO_DEBUG=true e DEMO_MODE=true**. A conta de demonstração não tem senha utilizável. Não exponha a demonstração à internet.

### Docker local

Crie `.env` a partir de `.env.example`, defina `POSTGRES_PASSWORD` e execute:

```sh
docker compose up --build
```

Abra http://localhost:8080. O Compose fornecido é exclusivo para demonstração local e mantém PostgreSQL e arquivos em volumes. Não publica o banco nem a API diretamente. Consulte [implantação](docs/DEPLOYMENT.md) para preparar produção.

## Testes e qualidade

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
.\.venv\Scripts\python.exe backend\manage.py check
.\.venv\Scripts\python.exe backend\manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe backend\manage.py test clinic
cd frontend
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Os testes cobrem isolamento entre clínicas, perfis, CSRF, agenda, imutabilidade de evoluções, uploads privados, exportação CSV, consentimento do copiloto, cálculos ópticos e formulários React. As chamadas ao provedor de IA são simuladas nos testes. Não representam validação clínica nem homologação das integrações.

O TypeScript carrega os tipos de cliente do Vite para reconhecer imports de CSS, fontes e outros arquivos. A verificação de imports com efeitos colaterais está ativa também no build. No VS Code, o workspace aponta para a versão TypeScript instalada em `frontend/node_modules`; se o editor solicitar a escolha, selecione **Use Workspace Version**.

## Organização

```text
backend/clinic/       Modelos, validações, API, auditoria e testes
backend/config/       Configuração Django e rotas
frontend/src/pages/  Telas e fluxos do consultório
frontend/src/ui.tsx  Componentes compartilhados e carregamento de dados
scripts/             Iniciar e encerrar desenvolvimento no Windows
deploy/              Nginx para o ambiente Docker local
docs/                Escopo, arquitetura, instalação e critérios de validação
```

## Documentação

- [Matriz do pedido original e limites desta versão](docs/FEATURES.md)
- [Arquitetura, API e regras de acesso](docs/ARCHITECTURE.md)
- [Implantação e configuração de IA](docs/DEPLOYMENT.md)
- [Validação da entrega e roteiro de homologação](docs/VALIDATION.md)
- [Referências técnicas e de produto](docs/REFERENCES.md)

`main` contém a versão entregue. `dev` parte da mesma versão para a continuidade do desenvolvimento. O CI verifica ambas as branches.
