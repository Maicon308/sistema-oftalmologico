# Escopo da versão 0.1

O pedido original descreve um produto de grande porte. Esta versão entrega os fluxos internos listados abaixo e identifica explicitamente o que ainda exige desenvolvimento, contratação, credenciais, equipamento ou homologação. Recursos pendentes não são simulados como ativos na interface.

| Área solicitada | Implementado e persistente | Ainda necessário |
| --- | --- | --- |
| Cockpit / PEP | Contexto ocular, alergias, medicamentos, evoluções, PIO, última refração, exames e histórico juntos; rascunho e finalização imutável; proteção contra saída com notas não salvas | Assinatura do PEP, adendos vinculados formalmente, certificação e validação clínica |
| Voz e copiloto | Captura por MediaRecorder, endpoint de transcrição e organização estruturada de texto; controle de consentimento e perfil; nenhuma gravação automática de prontuário | Chave e conta do provedor, validação do modelo e política de tratamento de dados; sugestões autônomas de CID e conduta não estão implementadas |
| Subespecialidades | Seleção de roteiro de geral, glaucoma, retina, catarata/refrativa e lentes de contato; campos de contexto adaptados | Progressão estatística de glaucoma, aberrometria e protocolos clínicos especializados validados |
| Refração | OD/OE, esférico, cilindro, eixo, adição, prisma, base, DNP, AV com/sem correção e perto; transposição; histórico de cinco anos | Cicloplegia e medições específicas adicionais, conforme fluxo da médica |
| Desenhos | Desenho vetorial sobre esquema do fundo de olho de ambos os olhos; desfazer; mouse, toque e caneta | Esquemas adicionais de córnea, cristalino, ângulo e pálpebras |
| Equipamentos / PACS | Importação manual de PNG/JPEG/WebP, metadados e acesso autenticado à imagem | DICOM/DICOMweb, armazenamento PACS, visualizador de séries, autorrefrator, lensômetro, tonômetro, OCT, topógrafo e biômetro; conectores por fabricante |
| Comparador e laudos | Comparação do mesmo paciente/tipo/olho; zoom, brilho e rotação sincronizados; laudo com estrutura editável | Medidas automáticas, imagens diagnósticas multiframe e IA interpretativa de exames |
| Óculos / lentes de contato | Rascunhos, dados de refração e campos de marca, curva base, diâmetro e descarte; impressão/PDF pelo navegador | Layouts adicionais e fluxos de assinatura |
| Prescrição medicamentosa | Conteúdo digitado pela médica e instruções; rascunho claramente identificado | Bulário licenciado, interações/alergias por medicamento, assinatura ICP-Brasil, validação ITI/CFM, QR verificável, SNCR quando aplicável, envio oficial |
| Telemedicina | Integração identificada como pendente | LiveKit, salas autenticadas, consentimentos, registro, gravação e infraestrutura de mídia |
| Cirurgias | Hospitais, horários, equipe, olho, LIO, potência, série, fórmula usada externamente, checklist e refração alvo/residual; erro absoluto médio | Calculadoras Barrett/Kane/Haigis, otimização de constantes, documentos assinados e coordenação automática com hospitais |
| Agenda / recepção | Criar, remarcar, cancelar, check-in, iniciar/concluir; duração por atendimento; validação de sobreposição da agenda de uma médica por clínica | Bloqueios recorrentes, múltiplos profissionais na mesma clínica, encaixes sobrepostos e regras automáticas de dilatação |
| WhatsApp / pré-anamnese | Fila interna de acompanhamento, texto preparado, consentimento de contato e registro manual | WhatsApp Business oficial, templates aprovados, webhook, chatbot, confirmação automática e portal público de pré-anamnese |
| Financeiro / TISS | Recebíveis, repasses, glosas, baixa por data/meio e CSV | Guias consulta/SP-SADT, tabelas TUSS licenciadas/atualizadas, XML por versão e XSD ANS, envio/retorno de operadoras, Pix integrado, cartão e NFS-e |
| BI | Contagens reais, receita recebida, pendências e gráfico semanal; resultados refrativos cirúrgicos registrados | Faturamento líquido com despesas, funil de conversão cirúrgica, coortes de retorno e comparativos de origem |
| CRM ético | Retorno anual/semestral, pós-operatório e lentes, mensagens preparadas e status manual | Agendador de tarefas, envio programado, política de consentimento e monitoramento de entregas |
| Segurança | Login com sessão, CSRF, isolamento por clínica, perfis, auditoria, arquivos autenticados e configuração de produção restritiva | MFA/SSO, auditoria externa imutável, backup/restauração, criptografia de armazenamento, avaliação LGPD/CFM/SBIS e revisão especializada |

## Fluxo de demonstração

1. Entre em **Explorar demonstração**.
2. Abra a agenda e registre a chegada de um paciente confirmado.
3. Entre no cockpit, revise o histórico e preencha medidas e evolução.
4. Salve um rascunho; navegue para outra tela e volte para verificar a persistência.
5. Transponha uma refração preenchida e compare os registros anteriores.
6. Faça um desenho no mapa ocular e salve novamente.
7. Finalize a evolução após revisão: o backend recusa alterações posteriores nesse registro.
8. Importe uma imagem de teste na central de exames e registre um laudo.
9. Prepare um documento óptico e visualize o rascunho para impressão.
10. Confira uma cirurgia, complete o checklist e registre os dados da lente.
11. Registre um recebimento e exporte os lançamentos.
12. Atualize o nome da clínica nas configurações.

Todos os dados iniciais são fictícios. Não há captura de exames reais nem serviços externos configurados na entrega.
