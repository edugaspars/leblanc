# Tarefas — app pessoal (PWA)

App de tarefas pessoais e de trabalho, instalável no celular e no computador (inclusive no
notebook da empresa, sem administrador) e sincronizado entre todos os aparelhos. Usa só
serviços gratuitos.

## O que tem na v1

- **Tarefas** com título, documentação (texto livre), responsável, prazo, prioridade
  (alta/média/baixa), projeto e status (aguardando início, em andamento, aguardando
  aprovação, concluída).
- **Subtarefas** em checklist.
- **Tarefas recorrentes**: diária, semanal (escolhendo os dias) ou mensal. Ao concluir,
  a próxima é criada sozinha.
- **Arquivamento automático**: concluídas há mais de 7 dias vão para o Arquivo. Nada é
  apagado; dá para consultar e reabrir.
- **Visões**: Semana (painel inicial com resumo, atrasadas e sem prazo), Lista (busca e
  filtros), Status (colunas, com arrastar e soltar) e Arquivo.
- **Projetos** com cor e **filtro por projeto**.
- **Modo apresentação**: mostra só os projetos marcados (por exemplo, Trabalho) e esconde
  todo o resto, em todas as telas, até você sair. Vale só para o aparelho onde foi ligado.
- **Sincronização em tempo real** entre aparelhos.
- Tema claro/escuro automático. Atalho: tecla **N** cria tarefa.

Fica para as próximas versões: lembretes por notificação, conector com o Claude e visões
personalizáveis.

## Stack

| Parte | Serviço (plano gratuito) |
|---|---|
| Front-end | React + TypeScript + Vite + `vite-plugin-pwa` |
| Hospedagem | Cloudflare Pages |
| Banco, login (Google) e sincronização | Supabase |

### Segurança

- O banco usa **Row Level Security**: cada linha pertence a um usuário e só ele a lê ou altera.
- Uma **lista de e-mails permitidos** recusa o cadastro de qualquer outra conta Google, mesmo
  que alguém descubra o endereço do app.
- Visitantes sem login não têm permissão nenhuma nas tabelas.
- A chave do Supabase que vai no site é a **chave pública** (anon), feita para ficar exposta;
  quem protege os dados são as regras acima. A chave secreta (service_role) **nunca** entra
  neste projeto.

Essas regras foram testadas em um Postgres local (um segundo usuário não vê, não altera e
não injeta tarefas; sem login, acesso negado).

> Observação: no plano gratuito, o Supabase pausa projetos sem nenhum uso por 7 dias.
> Usando o app normalmente isso não acontece; se acontecer, nada se perde: basta clicar
> em "Restore" no painel do Supabase.

## Rodar no computador (modo demonstração)

Sem configurar nada, o app roda com dados de exemplo guardados só no navegador:

```bash
npm install
npm run dev     # abre em http://localhost:5173
npm test        # testes da recorrência
npm run build   # gera a versão de produção em dist/
```

## Colocar no ar (passo a passo, uma vez só)

### 1. Supabase (banco e login)

1. Crie uma conta em [supabase.com](https://supabase.com) e um projeto novo
   (região sugerida: **South America (São Paulo)**). Guarde a senha do banco.
2. No projeto, abra **SQL Editor**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql)
   e clique em **Run**.
3. Ainda no SQL Editor, libere o seu e-mail (o mesmo da conta Google):
   ```sql
   insert into private.allowed_emails (email) values ('seu-email@gmail.com');
   ```
4. Em **Project Settings → API** (ou **Data API**), copie a **Project URL** e a chave
   **anon / public** (ou "publishable"). Elas vão no passo 3.

### 2. Login com Google

1. Acesse o [Google Cloud Console](https://console.cloud.google.com), crie um projeto
   (ex.: "Tarefas").
2. Em **APIs e serviços → Tela de consentimento OAuth** (ou "Google Auth Platform"):
   tipo **Externo**, preencha nome e e-mail, e adicione o seu e-mail como **usuário de teste**.
3. Em **Credenciais → Criar credenciais → ID do cliente OAuth**: tipo **Aplicativo da Web**.
   Em **URIs de redirecionamento autorizados**, coloque:
   `https://SEU-PROJETO.supabase.co/auth/v1/callback`
   (o endereço exato aparece no Supabase, em **Authentication → Sign In / Providers → Google**).
4. Copie o **ID do cliente** e a **chave secreta do cliente** para o Supabase em
   **Authentication → Sign In / Providers → Google**, ative e salve.

### 3. Cloudflare Pages (hospedagem)

1. Crie uma conta em [cloudflare.com](https://dash.cloudflare.com).
2. **Workers & Pages → Create → Pages → Connect to Git** e escolha este repositório.
3. Configuração do build:
   - Framework: **Vite** (ou nenhum)
   - Build command: `npm run build`
   - Output directory: `dist`
   - Variáveis de ambiente: `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (do passo 1.4)
4. Depois do primeiro deploy, anote o endereço (ex.: `https://tarefas-xxx.pages.dev`).
   A cada novo push no GitHub, o site se atualiza sozinho.

### 4. Ligar o endereço ao login

No Supabase, em **Authentication → URL Configuration**:

- **Site URL**: o endereço do Cloudflare (ex.: `https://tarefas-xxx.pages.dev`)
- **Redirect URLs**: adicione `https://tarefas-xxx.pages.dev/**` e, para desenvolvimento,
  `http://localhost:5173/**`

### 5. Instalar como app

- **Windows (Chrome ou Edge)**: abra o endereço, faça login e clique no ícone de instalar
  na barra de endereço (ou menu **⋯ → Aplicativos → Instalar este site como aplicativo**).
  Não precisa de administrador.
- **Android (Chrome)**: menu **⋮ → Instalar app** (ou "Adicionar à tela inicial").

## Estrutura do código

```
supabase/schema.sql      tabelas, segurança e tempo real
src/lib/types.ts         tipos e valores (status, prioridades)
src/lib/dates.ts         datas sem horário (AAAA-MM-DD)
src/lib/recurrence.ts    regras de recorrência (+ testes)
src/lib/store.ts         acesso aos dados: Supabase ou modo demonstração
src/state.tsx            estado do app e ações (concluir, arquivar, modo apresentação)
src/views/               Semana, Lista, Status, Arquivo
src/components/          cartão, editor de tarefa, projetos, cabeçalho, login
scripts/gerar-icones.mjs gera os ícones PNG a partir de public/icon.svg
```
