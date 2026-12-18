# Automacao MCP (Sol)
Hub: OpenCode no PC de casa. Modelo principal: z-ai/glm-5.2 (NVIDIA);
reserva rapida: nvidia/nemotron-3-super-120b-a12b.
MCPs: blender (mcp-for-blender), github (repo Soluccio/emberfall),
premiere (avaliar servidor MCP do Premiere/After Effects).
Fluxo Emberfall: modelar no Blender -> exportar .glb (escala metros,
clipes Idle/Walk/Run/Attack/Hit/Death) -> commit no repo -> Layla
integra e audita. Salvar arquivo antes de qualquer execucao de codigo
da IA no Blender/Premiere. Um servidor MCP por vez por aplicativo.
