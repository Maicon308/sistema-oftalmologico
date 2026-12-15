# Validação da versão 0.1

## Verificações automatizadas

- **37 testes Django**, executados em SQLite temporário: autenticação e CSRF, isolamento de clínicas e relações, perfis de acesso, agenda e conflitos, datas e limites, refração e desenho, finalização imutável, revisão auditada, checklist cirúrgico, pagamentos, CSV, imagens privadas, cadastro da clínica, demonstração restrita e integração de IA simulada.
- **11 testes frontend**: 4 testes de transposição e 7 fluxos React com API simulada, incluindo login demo, cadastro, conflito de agenda, gravação de evolução, proteção de notas não salvas, restrição da recepção e IA desativada.
- Compilação TypeScript e build Vite.
- Tipos `vite/client` configurados e `noUncheckedSideEffectImports` ativo: o erro de reconhecimento de `./styles.css` foi reproduzido antes da correção e eliminado pela declaração do ambiente Vite.
- Ruff e formatação Python; Prettier no frontend.
- `manage.py check` e ausência de migrações pendentes no código.
- GitHub Actions configurado para `main`, `dev` e pull requests.
- Verificação HTTP real através do proxy Vite: login com CSRF e respostas 200 para sessão, painel e todas as coleções da API. Os dados de demonstração permaneceram preservados.
- Iniciadores Windows validados: execução de `Iniciar-Iris.bat`, reutilização de serviços ativos, inicialização do zero, espera por disponibilidade da API/interface, abertura do navegador e encerramento por `Parar-Iris.bat`, incluindo o processo filho do Python. A reinicialização reaproveitou as dependências já instaladas.

Os testes de componentes executam em DOM simulado. Não validam o layout em um navegador real, comportamento específico de stylus, impressão real, microfone ou câmera.

## Limitações da validação nesta máquina

O conector de controle de navegador retornou `The browser access host is unavailable` e o conector nativo retornou erro de pipe indisponível, inclusive após reinicialização. Portanto, **a inspeção visual em navegador e o teste ponta a ponta com navegador real não foram executados nesta sessão**.

Docker não estava instalado/disponível no PATH. Os Dockerfiles e Compose foram preparados, mas o build dos containers não foi executado localmente. As integrações externas não foram testadas com equipamentos, certificados ou contas reais.

## Roteiro antes da homologação clínica

| Verificação manual | Resultado esperado |
| --- | --- |
| Desktop 1440×900, notebook 1280×720, celular 390×844 | Navegação e formulários utilizáveis; tabelas com rolagem própria |
| Login e logout | Sessão autorizada; dados inacessíveis após logout |
| Agenda / check-in / remarcar | Dados persistentes; sobreposição rejeitada com mensagem |
| Cockpit: editar, sair, cancelar saída | Conteúdo digitado preservado |
| Salvar e recarregar | Evolução e desenho reaparecem do banco |
| Finalizar e tentar editar pela API | Operação recusada |
| Upload de duas imagens do mesmo paciente/modalidade/olho | Comparação disponível com zoom sincronizado |
| Importar arquivo disfarçado de imagem | Upload rejeitado |
| Imprimir rascunho | Documento legível em A4 com marcação de rascunho |
| Checklist de cirurgia incompleto | Preparar/concluir bloqueado |
| Baixa e exportação | Data, valor e status coerentes; CSV abre corretamente |
| Alterar nome da clínica | Cabeçalho e documentos atualizados |
| Duas clínicas e recepção | Dados clínicos isolados e operações bloqueadas por perfil |
| IA com credencial de homologação | Consentimento, transcrição e rascunho para revisão; nenhuma gravação automática |
| PostgreSQL sob concorrência | Agendamentos sobrepostos não gravados; finalização concorrente preservada |
| Backup e restauração | Banco e imagens íntegros no ambiente recuperado |

Testes técnicos não substituem homologação clínica ou avaliação de conformidade.
