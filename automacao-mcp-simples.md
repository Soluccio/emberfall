# Automação MCP — versão simples
Objetivo: OpenCode (com modelo gratuito da NVIDIA) controlando Blender e Premiere no seu PC.
## 1. Modelo
No OpenCode: /connect -> NVIDIA -> cola sua chave nvapi-.
Modelo principal: z-ai/glm-5.2. Reserva: nvidia/nemotron-3-super-120b-a12b.
## 2. Blender
PowerShell: winget install --id=astral-sh.uv -e
Reabre o PowerShell: uvx mcp-for-blender setup
No Blender: Edit > Preferences > Add-ons > ativa "Interface: MCP for Blender".
Viewport: tecla N > aba MCP for Blender > Start MCP Server.
## 3. Premiere
PowerShell: npm install -g adobe-premiere-pro-mcp
Depois: premiere-pro-mcp --install-cep
Skill: npx skills add hetpatel-11/Adobe_Premiere_Pro_MCP --skill premiere-pro-mcp
Reinicia o Premiere: Window > Extensions > MCP Bridge (CEP) > iniciar ponte.
## 4. Registrar no OpenCode (opencode.json)
{"mcp":{"blender":{"type":"local","command":["uvx","mcp-for-blender"],"enabled":true},
"premiere":{"type":"local","command":["npx","-y","adobe-premiere-pro-mcp"],"enabled":true}}}
## 5. Testar sem risco
Blender: "cria um cubo e salva". Premiere: projeto de TESTE, "mostra o que tem no projeto, nao muda nada".
Regras: salvar antes, sequencia duplicada, IA propoe cortes com timestamp antes de aplicar.
