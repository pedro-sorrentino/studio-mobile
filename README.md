# Studio Mobile — PWA para GitHub Pages
**Versão web 1.2.0** · HTML, CSS e JavaScript puros · sem servidor, banco remoto, npm, API paga ou conta Apple.

## Atualização da versão 1.2.0 (saída estéreo das faixas)
Cada microfone separado mantém a sua origem L ou R na captura e no armazenamento, mas alimenta os dois canais de reprodução em ganho unitário antes dos efeitos. A faixa individual utiliza saída central L+R, sem redução de panorâmica. O estéreo original mantém seus canais e o ajuste de panorama. Os controles de volume e o limitador continuam funcionando; os níveis gravados não são normalizados. Exportações individuais WAV original e processadas são estéreo. A opção Baixar captura original e o vídeo original conservam a captação bruta. Os projetos anteriores recebem o novo roteamento automaticamente, sem regravar nem modificar os blocos PCM.
Para atualizar da versão 1.1.0, substitua na raiz do repositório audio.js, app.js, index.html, sw.js e README.md pelos arquivos desta atualização. Após a publicação, abra o app no Safari; se necessário, acrescente ?v=1.2.0 ao fim do endereço para recarregar. Confira a versão no botão de ajuda (?).

## Atualização da versão 1.1.0 (REC e câmera)
Se o app já está publicado, extraia o arquivo desta atualização e envie os arquivos à mesma pasta onde está o index.html no repositório. Confirme o commit e aguarde a publicação em Settings > Pages ou Actions. Não altere o endereço do site nem limpe os dados do Safari.
Abra novamente o endereço HTTPS do app no Safari; se estiver vendo a versão anterior, acrescente ?v=1.1.0 ao fim do endereço (após a barra final) e recarregue. Confira a versão pelo botão de ajuda (?).
REC agora solicita o microfone diretamente. Ativar câmera solicita áudio e vídeo juntos, sem exigir teste prévio. O teste separado continua disponível. Se o processamento PCM principal falhar, o app tenta um motor PCM alternativo e, se necessário, MediaRecorder (áudio codificado pelo navegador). Neste último modo, não há medidores PCM ao vivo nem separação L/R; o arquivo original é preservado e pode ser baixado mesmo se a conversão para WAV não funcionar. Use a exportação do arquivo original para guardar uma cópia.
Se a permissão ou o hardware falhar, será exibida uma mensagem na tela de gravação. O botão poderá ser acionado novamente.

## 1. Publicar gratuitamente pelo GitHub
O GitHub Pages é uma hospedagem estática gratuita. Não será necessário contratar uma hospedagem ou publicar na App Store. No plano GitHub Free, o repositório precisa ser público; o código ficará acessível, **não suas gravações locais**.

### Passo a passo (Windows)
1. Extraia o ZIP em uma pasta no seu computador.
2. Acesse https://github.com/new, entre em sua conta e crie um repositório com o nome **studio-mobile**. Selecione **Public** e clique em **Create repository**.
3. Abra o repositório e clique em **Add file > Upload files** (em um repositório vazio, procure o link de envio de arquivos existentes).
4. Selecione todos os arquivos e a pasta **icons** extraídos, mantendo os nomes e a estrutura. Envie **o conteúdo da pasta**, não o ZIP nem uma pasta extra contendo tudo. Inclua o arquivo .nojekyll se o Windows o mostrar. A pasta tests é opcional para publicação.
5. Clique em **Commit changes**. Confirme que index.html aparece na raiz do repositório, ao lado de app.js, style.css, manifest.webmanifest, sw.js etc.
6. Na aba **Settings** do repositório, entre em **Pages**.
7. Em **Build and deployment > Source**, escolha **Deploy from a branch**.
8. Em **Branch**, escolha **main** e **/(root)**. Clique em **Save**.
9. Aguarde a publicação. O endereço aparecerá em **Settings > Pages**. Em geral será:
   `https://SEU-USUARIO.github.io/studio-mobile/`
   (Substitua SEU-USUARIO pelo nome real de sua conta.)
10. Abra esse endereço no Safari do iPhone. Use HTTPS. O acesso ao microfone não funciona abrindo index.html como arquivo local, nem em HTTP comum. Não use o visualizador de arquivos do GitHub.

### Estrutura na raiz do repositório
- index.html
- style.css
- app.js
- audio.js
- storage.js
- capture-worklet.js
- capture-compat.js
- dynamics-worklet.js
- manifest.webmanifest
- sw.js
- .nojekyll
- icons/icon-180.png
- icons/icon-192.png
- icons/icon-512.png
- README.md
- tests/core.test.mjs (opcional)

Todos os caminhos são relativos: funcionam também quando o site é publicado em /studio-mobile/ e não na raiz do domínio.

## 2. Instalar na tela inicial do iPhone
1. Abra o endereço publicado pelo Pages no **Safari**.
2. Toque no botão **Compartilhar**.
3. Escolha **Adicionar à Tela de Início**.
4. Se o iOS mostrar a opção **Abrir como App da Web**, ative-a.
5. Toque em **Adicionar**. O ícone Studio Mobile será criado.
6. Abra o ícone e permita o uso de microfone quando você tocar em REC ou Testar microfone. Permita a câmera apenas se desejar vídeo.

Depois de um primeiro acesso bem-sucedido, o Service Worker guarda o código e os ícones para uso offline; o IndexedDB guarda os projetos localmente. O iOS pode limitar o cache e o armazenamento, e pode tratar o Safari e o app instalado como armazenamentos distintos. Prefira abrir sempre pelo mesmo ícone/endereço e faça backups.

## 3. Usar o LARK A1
Este projeto utiliza Web Audio/AudioWorklet, não AVFoundation. A entrada é solicitada ao navegador, que pode decidir outra rota e outra quantidade de canais. O indicador de canais mostra o que chegou ao processamento Web Audio. A taxa mostrada é a taxa PCM do AudioContext, não comprovação da taxa/bit depth do conversor físico.

1. Conecte o receptor e, no LarkSound, configure Stereo. O manual documenta Stereo e Mono; a exposição L/R do modelo, firmware e iPhone deve ser conferida.
2. Abra Gravar, escolha Testar microfone e confira a entrada indicada. Se aparecerem dispositivos, selecione o receptor pelo menu. Pode aparecer como entrada padrão sem nome.
3. Se apenas um canal aparecer, grave o áudio mono sem tentar separar fontes.
4. Se houver dois canais, teste cada transmissor separadamente. Se a voz aparece no L e o violão no R de forma independente, marque as duas confirmações e selecione Separar L/R. Se os dois sinais estiverem misturados nos canais, preserve Estéreo original. Use Inverter voz e violão caso o roteamento seja inverso.
5. Ajuste ganho no LarkSound/receptor e observe RMS e pico/clipping do app. O navegador não controla ganho físico USB. As solicitações de desligar cancelamento de eco, redução de ruído e ganho automático podem ser ignoradas pelo navegador.
6. Pressione REC. Mantenha a tela ativa e o navegador em primeiro plano. O app tentará solicitar Wake Lock quando disponível.
7. Pressione STOP para finalizar e abrir o editor.

## 4. O que o código implementa
- Interface responsiva, cinco áreas (Biblioteca, Gravação, Editor, Mixer, Exportação), ícone e instalação PWA. Não exige login nem conexão após cache bem-sucedido.
- Captura PCM por AudioWorklet ou ScriptProcessor alternativo, níveis RMS/pico e waveform do sinal recebido. Salva blocos Float32 reais em IndexedDB, mantendo canais de uma mesma sessão alinhados. Grava escala de até dois canais; trata mono sem inventar canais. Pause/retome para captura de áudio (vídeo contínuo sem pausa).
- Exportação original WAV 16/24 bits a partir do PCM (24 bits é a profundidade do arquivo, não prova da resolução física). Seleção 44,1/48 kHz como solicitação ao navegador; o áudio pode ter sido reamostrado pelo Safari.
- Biblioteca local, renomear, duplicar, excluir, autosave de metadados, importar arquivos de áudio mono/estéreo decodificados, backup completo .studiomobile (Float32 original, edições e vídeo) e restauração pela biblioteca.
- Editor não destrutivo de clipes selecionáveis, ajuste de posição, início/duração, divisão no cursor, remoção, duplicação de clipe/faixa, fade-in/out, desfazer/refazer durante sessão de edição. Waveforms baseadas em áudio real. Edição de tempo por sliders, não arraste livre.
- Reprodução multifaixa por agenda Web Audio, volume/pan, mute/solo, medidores, 18 presets (10 voz e 8 violão), equalizador 5 bandas, presença/brilho/ressonância, passa-altas, compressão, expansor/gate suave e de-esser dinâmico por AudioWorklet, reverb convolucional, delay, saturação, bypass por faixa/per efeito. Master com limitador aproximado e proteção contra picos (não true peak). Presets são pontos de partida, não calibrados em hardware real.
- Exportação de WAV estéreo mixado e faixas originais/processadas; M4A somente se o navegador oferecer audio/mp4 via MediaRecorder, em tempo real. O encoder é do próprio navegador e pode incluir preenchimento. Se o AudioWorklet offline não estiver disponível, desative Gate e De-esser para renderizar o restante dos efeitos.
- Câmera integrada usa a mesma entrada de áudio numa sessão MediaRecorder de vídeo quando suportado; preserva separadamente as faixas PCM. Exporta vídeo original, com áudio original, e mixagem processada separadamente. Não há remux de vídeo processado nem garantia de alinhamento por amostra entre vídeo e PCM.
- Captura encerra ao detectar mudança de canais, desconexão, mute, contexto suspenso, ausência prolongada de blocos ou saída de primeiro plano, quando o navegador permite. Blocos persistidos podem ser recuperados se a página fechar inesperadamente. Não há garantia de recuperar o último bloco ou vídeo parcial.

## 5. Limitações importantes desta opção gratuita
- **PWA não é app nativo.** Safari e iOS podem suspender ou interromper microfone ao bloquear a tela, minimizar, abrir a Câmera nativa, atender chamadas etc. Não se promete captura contínua em background. O app tenta preservar o áudio disponível e encerra ao sair do primeiro plano.
- **LARK A1:** o Safari pode fornecer apenas mono ou canais duplicados. A separação é física L/R após o teste, não é um separador de fontes por IA.
- Para reduzir RAM e risco de perdas, cada captura/importação é limitada a 5 minutos (projeto editado até aproximadamente 5 min 30 s para renderização). Até oito faixas de edição, criadas a partir da mesma captura, e até 100 clipes por faixa. Dispositivos com pouca memória podem precisar de sessões mais curtas. Use o botão STOP antes do limite.
- O dispositivo pode apagar dados de sites. Exportar backup ou áudio importante é essencial. Alterar o domínio, nome/endereço do repositório, trocar de dispositivo, limpar dados ou reinstalar pode alterar/perder o armazenamento local.
- O GitHub recebe apenas os arquivos públicos do aplicativo. Não envie backups, gravações ou dados privados ao repositório.
- **Estado da validação:** sintaxe de JavaScript e testes Node de lógica de captura L/R/mono, pausa, mudanças de canais, medição, WAV 16/24 bits, dinâmica, metadados e empacotamento passaram. Os testes adicionais com APIs simuladas verificaram REC direto, câmera, falhas de permissão e captura alternativa. O Chromium completo não estava disponível para executar testes de interface/Web Audio/IndexedDB neste ambiente. Não foi possível abrir/inspecionar a interface no navegador, provar a reprodução/exportação offline no Safari ou testar microfone/câmera reais. O código deve ser testado em iPhone antes de uso importante.

## 6. Checklist em iPhone
- [ ] Pages mostra o endereço HTTPS; o app abre sem erro e instala ícone.
- [ ] Primeiro acesso online, depois abrir offline; confirmar cache.
- [ ] Microfone interno: testar entrada, gravar 15 s, abrir e reproduzir.
- [ ] LARK A1 em Stereo: teste isolado de transmissores; medidores correspondentes; exportar originais e confirmar canais.
- [ ] LARK A1 em Mono: app apresenta uma única faixa ou preservar entrada misturada.
- [ ] Pausa, retomada, corte, mover posição, fade, duplicar, desativar efeitos e ouvir.
- [ ] Mixer: compare original/processado, pan, mute/solo e exportação WAV.
- [ ] Backup: exportar .studiomobile e importar; validar reprodução.
- [ ] Câmera integrada: gravação de vídeo e PCM; exportar vídeo.
- [ ] Sair do Safari/bloquear durante teste descartável; verificar recuperação e avisos.
- [ ] Testar gravação de 5 min e espaço livre; medir qualidade e estabilidade.
- [ ] Verificar download/compartilhamento para Arquivos do iPhone.

### Testes de desenvolvimento
Em um PC com Node.js 22+ instalado, na raiz da pasta execute:
`node --test tests/core.test.mjs`
Não requer instalação de dependências. Testes unitários simulam a alimentação de PCM nos processadores de áudio; não substituem testes de Web Audio no navegador.

### Documentação
- GitHub Pages gratuito: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- Instalar web app no iPhone: https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios
- Web Audio e AudioWorklet: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet
- Restrições de canais: https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints/channelCount
- MediaRecorder: https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder
