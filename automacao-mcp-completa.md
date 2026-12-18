# Automação MCP — versão completa e detalhada
## Arquitetura
OpenCode = hub. Modelo via NVIDIA API (gratuito, limite ~40 req/min).
MCP Blender: addon socket localhost:9876 + servidor uvx mcp-for-blender.
MCP Premiere: painel CEP dentro do Premiere + servidor Node local.
GitHub Soluccio/emberfall = ponte entre PC do Sol e Layla/Astra.
## Pré-requisitos
Blender 3.0+, Premiere Pro 2020+ (testado 26.0), Node.js 20+, uv, OpenCode, chave NVIDIA.
## Modelo: escolha e porquê
z-ai/glm-5.2 (flagship agêntico/tool calling), nemotron-3-super-120b-a12b (rápido),
deepseek-v4-flash (iteração), nemotron-3-ultra (difícil, lento). Evitar modelos
pequenos gratuitos pra modelagem: tool calling fraco = objeto empilhado/coordenada errada.
Catálogo NVIDIA gira: conferir ID exato na conta.
## Blender passo a passo
1) winget install --id=astral-sh.uv -e  2) reabrir PowerShell
3) uvx mcp-for-blender setup (detecta clientes, instala addon)
   Manual: uvx mcp-for-blender install-addon
4) Blender > Preferences > Add-ons > Interface: MCP for Blender (ativar)
5) Viewport N > MCP for Blender > Start MCP Server (localhost:9876)
6) Registrar no opencode.json (ver versão simples)
Segurança: IA executa Python arbitrário no Blender; salvar arquivo antes; socket sem
autenticação, só localhost; uma instância por vez.
## Premiere passo a passo
1) npm install -g adobe-premiere-pro-mcp
2) premiere-pro-mcp --install-cep ; premiere-pro-mcp --doctor (diagnóstico)
3) Skill: npx skills add hetpatel-11/Adobe_Premiere_Pro_MCP --skill premiere-pro-mcp
4) Reiniciar Premiere > Window > Extensions > MCP Bridge (CEP) > definir pasta da ponte > iniciar
5) Registrar no OpenCode; verificar conexão antes de editar (verify_premiere_connection)
Alternativas: CaYatur/PremiereProMCP (Setup.bat Windows), nguyenph88 (reels no beat,
skills pp-*), PremiereCopilot (hospedado, terceiro).
## Fluxos de trabalho
Emberfall: Blender modela -> exporta .glb (metros; clipes Idle/Walk/Run/Attack/Hit/Death)
-> commit no repo -> Layla integra/audita -> Sol aprova por parte.
Premiere: projeto de teste/sequência duplicada -> IA propõe cortes com timestamp ->
Sol aprova -> aplica. Prompts úteis: cortar silêncio >1s, remover retakes, punch-ins,
auditar timeline (flash frames/gaps), achar Shorts.
## Referências (YouTube/comunidade)
youtube.com/watch?v=AiJG-CVkvT8 ; youtube.com/watch?v=8GHa9Lra3QY ;
chadesheppard.com/premiere-pro-claude-code
## Problemas comuns
Ponte não conecta: Premiere/Blender abertos? painel aberto? sequência ativa?
Modelo chama ferramenta errada: trocar pra GLM-5.2. Servidor duplicado: fechar um cliente.
