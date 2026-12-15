# Arquitetura

## Aplicação

O React/TypeScript consome uma API Django REST na mesma origem. Em desenvolvimento, o proxy Vite encaminha `/api` para `127.0.0.1:8017`. No Compose local, Nginx serve o frontend e encaminha a API ao Gunicorn. Não se armazenam prontuários, tokens ou senhas em localStorage.

```mermaid
flowchart LR
    UI[React + TypeScript] --> Proxy[Vite local / Nginx]
    Proxy --> API[Django REST]
    API --> DB[(SQLite local / PostgreSQL)]
    API --> Files[Imagens privadas]
    API --> Audit[Auditoria e revisões]
    API -. consentimento e configuração .-> AI[API OpenAI]
```

`Clinic` delimita os dados. `Membership` relaciona um usuário Django a uma clínica e um perfil. Cada registro operacional contém a clínica, UUID e datas de criação/atualização. Esta versão utiliza **uma agenda médica por clínica**: múltiplas médicas na mesma clínica exigirão um modelo de recursos/profissionais antes de uso real.

## Papéis

| Recurso | Recepção | Médica / administrador da clínica |
| --- | --- | --- |
| Dados cadastrais, agenda, financeiro, acompanhamento | Leitura e gravação | Leitura e gravação |
| Alergias, medicações, histórico e marcadores clínicos | Omitidos pelo serializador | Leitura e gravação |
| Evoluções, exames, imagens, receitas e cirurgias | Bloqueado | Leitura e gravação |
| Configuração da identidade | Leitura | Leitura e gravação |
| Trilha de auditoria | Bloqueado | Leitura de eventos, sem snapshots clínicos |
| Copiloto | Bloqueado | Mediante consentimento e configuração |

O administrador da clínica não é automaticamente superusuário Django. A administração de usuários e vínculos é restrita ao painel administrativo. O backend atribui clínica e autoria pela sessão, ignorando esses valores enviados pelo cliente. Relações com pacientes/agendamentos de outra clínica são rejeitadas.

## API

| Rota | Métodos | Uso |
| --- | --- | --- |
| `/api/session/` | GET público | Estado da sessão e token CSRF |
| `/api/auth/login/` | POST com CSRF | Login; demonstração apenas em modo local explícito |
| `/api/auth/logout/` | POST autenticado | Encerrar sessão |
| `/api/patients/` | GET, POST | Lista/busca e cadastro |
| `/api/appointments/` | GET, POST | Agenda; filtro `date=AAAA-MM-DD` |
| `/api/encounters/` | GET, POST | Evoluções; filtro `patient=UUID` |
| `/api/exams/` | GET, POST multipart | Metadados e imagem |
| `/api/exams/{id}/image/` | GET autenticado | Conteúdo da imagem com autorização por clínica |
| `/api/prescriptions/` | GET, POST | Rascunhos |
| `/api/surgeries/` | GET, POST | Planejamento e resultados |
| `/api/charges/` | GET, POST | Recebíveis |
| `/api/charges/export/` | GET | CSV; aceita filtro `status` |
| `/api/followups/` | GET, POST | Acompanhamentos |
| `/api/{coleção}/{id}/` | GET, PATCH | Consultar/editar um registro autorizado |
| `/api/dashboard/` | GET | Indicadores calculados |
| `/api/settings/` | GET, PATCH | Identidade da clínica |
| `/api/integrations/` | GET | Estado real das integrações |
| `/api/audit/` | GET | Últimos 100 eventos operacionais |
| `/api/ai/structure/` | POST | Rascunho estruturado de notas |
| `/api/ai/transcribe/` | POST multipart | Transcrição de áudio consentido |
| `/api/health/` | GET público | Saúde do processo HTTP |

As coleções desta primeira versão não são paginadas; para volumes maiores, implementar paginação, filtros de período, índices adicionais e carregamento progressivo antes de ampliar a operação.

## Integridade

- Transações associam mutação e auditoria; snapshots clínicos são normalizados para JSON e mantidos no banco.
- Uma evolução finalizada não pode voltar a rascunho, ser alterada ou apagada pela API. Uma nova evolução registra complementações.
- Atualização de evolução usa bloqueio de linha no PostgreSQL para evitar sobrescrita durante finalização concorrente.
- A agenda verifica interseção de intervalos e serializa gravações por clínica no PostgreSQL. SQLite é para demonstração, sem a mesma garantia de bloqueio concorrente.
- Cirurgias só podem ser preparadas/concluídas com os quatro itens do checklist conferidos.
- Valores financeiros usam Decimal; recebimentos têm data de baixa.
- Campos de refração, PIO, desenho e uploads possuem validações de estrutura/limites. Limites de entrada não substituem a avaliação clínica.
- O CSV neutraliza células que poderiam ser interpretadas como fórmulas.
- Auditoria possui eventos de criação, atualização, leitura e exportação; não é um log externo à prova de alteração por administradores do banco.
- Arquivos não são expostos por `/media/`; a leitura passa pela autorização da API. Imagens aceitas: PNG/JPEG/WebP, até 10 MB e 40 megapixels.
- Todas as respostas da API possuem `Cache-Control: private, no-store`.

## Copiloto

A chave fica no servidor. O áudio é encaminhado mediante ação e consentimento; não é salvo como arquivo permanente pelo aplicativo. A transcrição fica no editor do copiloto até ser aplicada. Notas estruturadas exigem JSON válido e não são salvas automaticamente. O médico revisa e salva o registro.

`store=false` é enviado na chamada Responses; isso não equivale, por si só, a contrato de retenção zero do provedor. As políticas do provedor, o tratamento de dados sensíveis e os acordos aplicáveis devem ser avaliados antes da ativação com pacientes reais. Os logs do aplicativo não incluem o áudio/texto encaminhado; os eventos registram a ação e o usuário.
