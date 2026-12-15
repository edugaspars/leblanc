# Leblanc — app de tarefas pessoal (PWA)

App de tarefas pessoais e de trabalho, instalável no celular e no computador (inclusive no
notebook da empresa, sem administrador). Cada pessoa entra com a **própria conta Google** e os
dados ficam **no Google Drive dela**, numa pasta privada do app. Funciona sem internet e
sincroniza quando a conexão volta.

**Endereço:** https://edugaspars.github.io/leblanc/

Não há servidor nem banco de dados: o site é estático (GitHub Pages) e conversa direto com o
Google Drive de quem está usando.

## Configurar o login (uma vez só, ~10 minutos)

Sem isso o site abre em **modo demonstração** (dados só no navegador).

1. Abra o [Google Cloud Console](https://console.cloud.google.com/) com a sua conta Google e
   crie um projeto (ex.: `Leblanc`).
2. Ative a **Google Drive API**: menu **APIs e serviços → Biblioteca**, busque
   "Google Drive API" e clique em **Ativar**.
3. Abra **Google Auth Platform** (ou **APIs e serviços → Tela de consentimento OAuth**):
   - **Branding**: nome do app (`Leblanc`) e seu e-mail de suporte.
   - **Branding** também pede, para poder publicar:
     - Página inicial: `https://edugaspars.github.io/leblanc/`
     - Política de Privacidade: `https://edugaspars.github.io/leblanc/privacidade.html`
     - Termos de Serviço: `https://edugaspars.github.io/leblanc/termos.html`
     - Domínio autorizado: `edugaspars.github.io`
   - **Público (Audience)**: tipo **Externo**. Clique em **Publicar app** para que qualquer
     pessoa possa entrar. (Enquanto estiver em "Teste", só os e-mails adicionados como
     usuários de teste conseguem entrar, e o Google pede o consentimento de novo a cada
     7 dias.)
   - **Acesso a dados (Data Access)**: adicione o escopo
     `https://www.googleapis.com/auth/drive.appdata`. É o único que o app usa: ele só enxerga
     a própria pasta oculta no Drive, nunca os arquivos da pessoa.
4. Em **Clientes (Clients) → Criar cliente**:
   - Tipo: **Aplicativo da Web**
   - **Origens JavaScript autorizadas**: `https://edugaspars.github.io` e, para testar no
     computador, `http://localhost:5173`
   - Não precisa de URI de redirecionamento.
   - Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`).
5. No GitHub, em **Settings → Secrets and variables → Actions → aba Variables → New repository
   variable**: nome `GOOGLE_CLIENT_ID`, valor = o ID copiado. (O ID do cliente é público por
   natureza; não é senha.)
6. Em **Settings → Pages**, confira se **Source** está em **GitHub Actions**.
7. Em **Actions → Publicar no GitHub Pages → Run workflow** (ou faça qualquer push). Em 1 ou 2
   minutos o site está no ar com o login funcionando.

## Instalar como app

- **Windows (Chrome ou Edge)**: abra o endereço, entre com o Google e clique no ícone de
  instalar na barra de endereço (ou menu **⋯ → Aplicativos → Instalar este site como
  aplicativo**). Não precisa de administrador.
- **Android (Chrome)**: menu **⋮ → Instalar app** (ou "Adicionar à tela inicial").

## Como os dados funcionam

- Tudo fica num arquivo `tarefas.json` na pasta oculta do app no Drive (appDataFolder). Ele
  não aparece na lista de arquivos do Drive; dá para ver o espaço usado e apagar em
  **drive.google.com → Configurações → Gerenciar apps**.
- O aparelho guarda uma cópia: o app abre e funciona **sem internet**, e as alterações sobem
  quando a conexão volta. O selo ao lado do nome mostra a situação (`✓ salvo`, `• salvando`,
  `⚡ offline`, `↻ reconectar`).
- Sincroniza ao abrir, ao voltar para o app, quando a internet volta e a cada 30 segundos com
  o app aberto. Se a mesma tarefa for editada em dois aparelhos, vale a edição mais recente.
- A sessão do Google dura cerca de 1 hora; o app tenta renovar sozinho. Se o navegador
  bloquear, o selo vira **↻ reconectar**: um clique renova, sem perder nada.
- **Sair da conta** apaga a cópia deste aparelho (os dados continuam no Drive).

## O que tem na v1

- **Tarefas** com título, documentação (texto livre), responsável, prazo, prioridade
  (alta/média/baixa), projeto e status (aguardando início, em andamento, aguardando
  aprovação, concluída).
- **Subtarefas** em checklist.
- **Tarefas recorrentes**: diária, semanal (escolhendo os dias), mensal ou anual, a cada N
  períodos. No mensal: dia fixo (ex.: 30, vira o último dia em meses curtos), último dia do
  mês, N-ésimo ou último dia útil (segunda a sexta, sem feriados nacionais) e N-ésimo ou último
  dia da semana (ex.: 2ª segunda-feira). Ao concluir, a próxima é criada sozinha.
- **Arquivamento automático**: concluídas há mais de 7 dias vão para o Arquivo. Nada é apagado;
  dá para consultar e reabrir.
- **Visões**: Semana (painel inicial com resumo, atrasadas e sem prazo), Lista (busca e
  filtros), Status (colunas, com arrastar e soltar) e Arquivo.
- **Projetos** com cor e **filtro por projeto**.
- **Modo apresentação**: mostra só os projetos marcados (ex.: Trabalho) e esconde o resto em
  todas as telas, até você sair. Vale só para o aparelho onde foi ligado.
- Visual minimalista em branco/preto com vidro (Liquid Glass via `@surdeddd/liquidglass`) nas
  barras e no botão de nova tarefa. Tema automático, claro ou escuro, e cor de destaque à
  escolha (menu → Aparência). Atalho: tecla **N** cria tarefa.

Próximas versões: lembretes por notificação, conector com o Claude e visões personalizáveis.

## Organizar com o Claude

Sem servidor, sem chave de API e sem custo: o Claude não acessa sua conta, ele só monta um link.

1. No app, menu ☰ → **Organizar com o Claude** → **Copiar e abrir o Claude**. Vão as tarefas não arquivadas e as regras do formato.
2. Cole numa conversa nova do Claude e peça o que quiser: criar tarefas de uma reunião, mudar prazos, concluir, reorganizar a semana.
3. Na resposta, toque em **Aplicar no Leblanc**. O app abre com uma prévia: desmarque o que não quiser e confirme.

Se o link não abrir, copie o bloco de código da resposta e cole no mesmo menu. As mudanças vão no trecho do link depois de `#`, que nunca sai do seu navegador.

## Desenvolvimento

```bash
npm install
npm run dev     # http://localhost:5173 (modo demonstração)
npm test        # testes de recorrência e da sincronização
npm run build   # versão de produção em dist/
```

Para testar o login no computador, crie `.env.local` com `VITE_GOOGLE_CLIENT_ID=...`
(veja `.env.example`).

O workflow `.github/workflows/deploy.yml` roda os testes em todo push e publica no Pages
quando o push é no branch principal do repositório.

## Estrutura do código

```
src/lib/google.ts        login (Google Identity Services, escopo drive.appdata)
src/lib/drive.ts         leitura e gravação do arquivo no appDataFolder
src/lib/merge.ts         junção dos dados de dois aparelhos (+ testes)
src/lib/store.ts         cópia local, sincronização e modo demonstração
src/lib/account.ts       entrar e sair da conta
src/lib/recurrence.ts    regras de recorrência (+ testes)
src/lib/ai.ts            ponte com o Claude: pedido, leitura do link e prévia (+ testes)
src/state.tsx            estado do app e ações (concluir, arquivar, modo apresentação)
src/views/               Semana, Lista, Status, Arquivo
src/components/          cartão, editor de tarefa, projetos, cabeçalho, login
scripts/gerar-icones.mjs gera os ícones PNG a partir de public/icon.svg
```
