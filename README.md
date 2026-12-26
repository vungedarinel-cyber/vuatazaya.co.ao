# Vuatazaya

Loja online da Vuatazaya: T-shirts reais da marca, pedidos de tamanhos, assistente de apoio e painel administrativo.

## Executar localmente

Requer Node.js 18 ou superior; não há dependências externas para instalar.

```powershell
node server.js
```

Abra `http://localhost:3000`. Para escolher outra porta, defina a variável `PORT` antes de iniciar.

## O que está incluído

- Catálogo público de T-shirts Vuatazaya, organizado pelas fotografias fornecidas pela marca; ténis e acessórios genéricos removidos.
- Carrinho com tamanhos e quantidades selecionáveis, preservado no navegador.
- Formulário de pedido que valida os artigos e regista pedidos de orçamento quando o administrador ainda não definiu o preço.
- Inscrição para novidades, guardada localmente após consentimento explícito; não envia emails automaticamente.
- Assistente leve baseado em regras e pesquisa por palavras-chave: sugere artigos, combinações, tamanhos e informação de encomendas. Para ideias visuais, cria um briefing textual que o cliente pode copiar; não gera imagens nem chama um modelo de IA externo.
- Som de notificação opcional, desligado por omissão.
- Painel privado em `/admin.html` para atualizar produtos, preços, tamanhos, imagens, estados dos pedidos e pagamentos.

## Endpoints

- `GET /api/health` — estado do servidor.
- `GET /api/products` — catálogo.
- `POST /api/chat` — sugestões e briefings; recebe `{ "message": "..." }`.
- `POST /api/orders` — regista uma encomenda pendente; valida novamente os artigos e os preços no servidor.
- `POST /api/newsletter` — regista `{ "email": "...", "consent": true }` para receber novidades.

## Antes de aceitar encomendas reais

O pedido com cartão **não cobra o cliente**: fica pendente e a loja informa que a confirmação será feita pela equipa. Ligue um gateway de pagamentos que opere em Angola para criar sessões de pagamento seguras; não recolha nem guarde números de cartão neste site. Configure também logística, contactos oficiais, política de privacidade, retenção de dados, notificações e armazenamento protegido. No Windows, os registos ficam em `%LOCALAPPDATA%\Vuatazaya` (normalmente `C:\Users\<utilizador>\AppData\Local\Vuatazaya`); noutros ambientes, o padrão é a pasta `data` do projeto. Pode definir `VUATAZAYA_DATA_DIR` para usar outro diretório gravável. A lista de novidades fica guardada, mas ainda não está ligada a um serviço de envio de emails. As imagens do catálogo e as fontes tipográficas carregam de serviços externos.

Os produtos, descrições, tamanhos e preços atuais são exemplos de demonstração, não uma lista de stock confirmada pela marca. Substitua-os por dados e fotografias autorizados antes de publicar ou aceitar encomendas reais.

## Painel administrativo

A página privada fica em `/admin.html`. O primeiro administrador usa `vuatazaya@gmail.com` e a senha deve ser definida através da variável de ambiente `VUATAZAYA_ADMIN_PASSWORD` (mínimo 12 caracteres), nunca guardada no repositório. Defina também `VUATAZAYA_ADMIN_EMAIL`. O painel permite gerir produtos, preços, tamanhos, imagens, pedidos, estados de pagamento e inscrições. A senha anteriormente partilhada na conversa deve ser considerada comprometida; configure uma nova, única, antes da publicação.

## Publicação recomendada

A opção recomendada é Render.com, com disco persistente para encomendas, produtos e imagens. O ficheiro `render.yaml` prepara o serviço e fixa o diretório raiz do repositório. Antes de publicar, execute `.\scripts\import-brand-assets.ps1` para copiar as sete fotografias autorizadas para a pasta de assets correspondente à estrutura do projeto; sem essas fotografias, o servidor devolve um erro de imagem explícito em vez de apresentar imagens de substituição. O servidor aceita os ficheiros públicos na pasta `public/` (recomendado) ou, para compatibilidade com um repositório enviado sem essa pasta, na raiz — neste último caso, apenas os ficheiros públicos conhecidos podem ser servidos. Se a senha do administrador ainda não estiver configurada, a loja pública inicia normalmente, mas o login de administração fica desativado até definir `VUATAZAYA_ADMIN_PASSWORD`.

1. Suba o projeto e as fotografias autorizadas para GitHub/GitLab privado, preservando `public/` e `public/assets/`.
2. Crie o Blueprint no Render a partir de `render.yaml`.
3. Defina `VUATAZAYA_ADMIN_PASSWORD` como segredo forte (não reutilize a senha inicial anteriormente partilhada no chat; altere-a antes de publicar).
4. Configure a DNS do domínio `vuatazaya.co.ao` para apontar para o serviço Render conforme as instruções do Render.
5. Configure HTTPS pelo provedor.

Se o Render mostrar `Couldn't find a package.json file`, confirme que a ligação usa o repositório correto, a branch `main` e o diretório raiz vazio (não `public`); depois faça um novo deploy do último commit, que contém `package.json`.

Até ligar um gateway angolano, os métodos cartão, transferência e entrega ficam disponíveis como estados operacionais; nenhuma cobrança real é executada sem credenciais e integração segura do gateway.

Para respostas generativas ou geração efetiva de imagens, integre um fornecedor de IA no servidor usando credenciais guardadas em variáveis de ambiente — nunca no navegador nem no repositório. O assistente atual funciona sem credenciais e identifica-se como um sistema de sugestões.
