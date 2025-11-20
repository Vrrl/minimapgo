/* CONFIGURAÇÕES GERAIS */
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

// Configurações do Mapa e Câmera
const MAP_SCALE = 4; // Aumenta o tamanho do mapa em 4x
const VIEW_DISTANCE = 700; // Distância de visão
const FOV_ANGLE = Math.PI / 1.5; // Abertura do campo de visão (aprox 120 graus)
const PROXIMITY_VISION_RADIUS = 50; // Raio do círculo de proximidade (visão 360 graus)
const GRID_SIZE = 100; // Tamanho da grade do mapa

// Configurações do Jogador
const PLAYER_BASE_RADIUS = 8; // Raio base do jogador
const PLAYER_RADIUS_MULTIPLIER = 0.6; // Multiplicador do raio do jogador
const PLAYER_BASE_SPEED = 5; // Velocidade base do jogador
const PLAYER_SPEED_MULTIPLIER = 2; // Multiplicador da velocidade do jogador
const PLAYER_STROKE_WIDTH = 3; // Largura da borda do jogador

// Configurações de Mira e Tiro
const TRIANGLE_SIZE = 8; // Altura do triângulo de mira
const TRIANGLE_BASE_MULTIPLIER = 1.9; // Multiplicador da base do triângulo
const TRIANGLE_OPACITY = 0.8; // Opacidade do triângulo de mira
const SHOOT_DISTANCE = 1000; // Distância máxima do tiro
const FORWARD_DISTANCE = 100; // Distância para calcular posição do mouse no mundo

// Configurações de Controle
const MOUSE_SENSITIVITY = 0.003; // Sensibilidade do mouse para rotação
const MAX_ROTATION_PER_FRAME = 0.25; // Velocidade máxima de rotação por frame (radianos)
const MOUSE_MOVE_THRESHOLD = 1; // Threshold mínimo de movimento do mouse para atualizar rotação

// Configurações Visuais
const BOMB_RADIUS = 12; // Raio da bomba plantada
const BOMBSITE_ALPHA = 0.3; // Opacidade dos bombsites
const FOG_OF_WAR_OPACITY = 0.1; // Opacidade do fog of war

// Cores e Times
const TEAM_CT = 1;
const TEAM_TR = 2;
const COLOR_CT = '#5D79AE';
const COLOR_TR = '#C19A4B';

// Cores dos jogadores (Padrão CS)
const PLAYER_COLORS = ['#FFFF00', '#800080', '#00FF00', '#0000FF', '#FFA500']; // Amarelo, Roxo, Verde, Azul, Laranja

// Estado do Jogo
let gameState = {
  roundsCT: 0,
  roundsTR: 0,
  timer: 115, // 1:55
  bombPlanted: false,
  bombTimer: 0,
  roundActive: true,
  roundWinner: null,
};

// Câmera
let camera = { x: 0, y: 0 };

// Mapa (Dust 2 Simplificada - Coordenadas baseadas em 800x800 originais)
// Paredes são retângulos [x, y, w, h]
let WALLS = [
  // Bordas do Mapa
  [0, 0, 800, 50],
  [0, 750, 800, 50],
  [0, 0, 50, 800],
  [750, 0, 50, 800],

  // Meio (Mid)
  [350, 300, 100, 200],

  // Estrutura entre Longo A e Meio
  [500, 200, 150, 400],

  // Estrutura B Tunnels
  [150, 150, 150, 200],

  // Caixa no Bombsite A
  [650, 150, 40, 40],

  // Caixa no Bombsite B
  [150, 100, 40, 40],

  // Parede CT Spawn
  [300, 50, 200, 50],
];

// Zonas de Plant (Retângulos)
let BOMB_SITES = {
  A: { x: 600, y: 100, w: 100, h: 100, label: 'A' },
  B: { x: 100, y: 80, w: 100, h: 100, label: 'B' },
};

// Aplicar escala ao mapa
WALLS.forEach(w => {
  w[0] *= MAP_SCALE;
  w[1] *= MAP_SCALE;
  w[2] *= MAP_SCALE;
  w[3] *= MAP_SCALE;
});

for (let key in BOMB_SITES) {
  BOMB_SITES[key].x *= MAP_SCALE;
  BOMB_SITES[key].y *= MAP_SCALE;
  BOMB_SITES[key].w *= MAP_SCALE;
  BOMB_SITES[key].h *= MAP_SCALE;
}

const WORLD_WIDTH = 800 * MAP_SCALE;
const WORLD_HEIGHT = 800 * MAP_SCALE;

// Jogadores
class Player {
  constructor(id, x, y, team, colorIndex) {
    this.id = id;
    this.x = x * MAP_SCALE; // Ajustar spawn
    this.y = y * MAP_SCALE; // Ajustar spawn
    this.team = team;
    this.radius = PLAYER_BASE_RADIUS * (MAP_SCALE * PLAYER_RADIUS_MULTIPLIER);
    this.color = PLAYER_COLORS[colorIndex];
    this.angle = 0;
    this.isAlive = true;
    this.hasBomb = team === TEAM_TR && id === 0; // Jogador principal começa com a bomba

    // Física
    this.speed = PLAYER_BASE_SPEED * PLAYER_SPEED_MULTIPLIER;
  }

  draw() {
    if (!this.isAlive) return;

    // Verifica se deve ser desenhado (se for o player local ou se estiver visível)
    // A lógica de visibilidade é feita no loop de draw principal para inimigos
    // Mas aqui desenhamos o corpo
    
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Desenhar Círculo do Player
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    
    // Se for do time do jogador principal, usa cor individual; se for inimigo, usa cor da equipe
    const playerTeam = players.length > 0 ? players[0].team : this.team;
    if (this.team === playerTeam) {
      // Time aliado: usa cor individual
      ctx.fillStyle = this.color;
    } else {
      // Time inimigo: usa apenas cor da equipe
      ctx.fillStyle = this.team === TEAM_CT ? COLOR_CT : COLOR_TR;
    }
    
    ctx.fill();
    ctx.strokeStyle = this.team === TEAM_CT ? COLOR_CT : COLOR_TR;
    ctx.lineWidth = PLAYER_STROKE_WIDTH;
    ctx.stroke();

    // Se tiver a bomba (mochila laranja)
    if (this.hasBomb && !gameState.bombPlanted) {
      ctx.fillStyle = 'red';
      ctx.fillRect(-this.radius/2, -this.radius/2, this.radius, this.radius);
    }

    // Triângulo de mira (na frente do jogador)
    const triangleSize = TRIANGLE_SIZE;
    const triangleBase = triangleSize * TRIANGLE_BASE_MULTIPLIER;
    const triangleDistance = this.radius + triangleSize; // Posição na frente da bola
    
    ctx.fillStyle = `rgba(255, 255, 255, ${TRIANGLE_OPACITY})`;
    ctx.beginPath();
    ctx.moveTo(triangleDistance, 0); // Ponto na frente
    ctx.lineTo(triangleDistance - triangleSize, -triangleBase / 2); // Canto superior
    ctx.lineTo(triangleDistance - triangleSize, triangleBase / 2); // Canto inferior
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  move(dx, dy) {
    if (!gameState.roundActive || !this.isAlive) return;

    let nextX = this.x + dx * this.speed;
    let nextY = this.y + dy * this.speed;

    // Limites do Mundo
    if (nextX < 0) nextX = 0;
    if (nextX > WORLD_WIDTH) nextX = WORLD_WIDTH;
    if (nextY < 0) nextY = 0;
    if (nextY > WORLD_HEIGHT) nextY = WORLD_HEIGHT;

    // Colisão simples com Paredes
    if (!checkCollision(nextX, this.y)) this.x = nextX;
    if (!checkCollision(this.x, nextY)) this.y = nextY;
  }
}

// Inicialização dos Arrays de Jogadores
let players = [];

function initRound() {
  players = [];
  gameState.timer = 115;
  gameState.bombPlanted = false;
  gameState.roundActive = true;
  overlay.style.display = 'none';

  // Spawn TR (Embaixo/Meio) - T Spawn
  // Jogador Principal (Nós) - Índice 2 (Verde)
  players.push(new Player(0, 400, 700, TEAM_TR, 2)); // VOCÊ

  // Outros TRs (Parados para futuro multiplayer)
  players.push(new Player(1, 380, 720, TEAM_TR, 0));
  players.push(new Player(2, 420, 720, TEAM_TR, 1));
  players.push(new Player(3, 360, 700, TEAM_TR, 3));
  players.push(new Player(4, 440, 700, TEAM_TR, 4));

  // Spawn CT (Topo/Meio) - CT Spawn
  players.push(new Player(5, 400, 100, TEAM_CT, 0));
  players.push(new Player(6, 380, 120, TEAM_CT, 1));
  players.push(new Player(7, 420, 120, TEAM_CT, 2)); // Inimigo verde
  players.push(new Player(8, 650, 150, TEAM_CT, 3)); // CT cuidando do A
  players.push(new Player(9, 150, 100, TEAM_CT, 4)); // CT cuidando do B
}

// C4 Lógica
let bombPosition = { x: 0, y: 0 };

// Input
const keys = {};
let mouseX = 0;
let mouseY = 0;
let mouseDeltaX = 0;
let mouseDeltaY = 0;
let worldMouseX = 0;
let worldMouseY = 0;
let pointerLocked = false;

window.addEventListener('keydown', e => (keys[e.key.toLowerCase()] = true));
window.addEventListener('keyup', e => (keys[e.key.toLowerCase()] = false));

// Solicitar pointer lock ao clicar no canvas
canvas.addEventListener('click', () => {
  if (!pointerLocked) {
    canvas.requestPointerLock = canvas.requestPointerLock || canvas.mozRequestPointerLock || canvas.webkitRequestPointerLock;
    canvas.requestPointerLock();
  }
});

// Detectar mudanças no pointer lock
document.addEventListener('pointerlockchange', lockChangeAlert, false);
document.addEventListener('mozpointerlockchange', lockChangeAlert, false);
document.addEventListener('webkitpointerlockchange', lockChangeAlert, false);

function lockChangeAlert() {
  if (document.pointerLockElement === canvas || 
      document.mozPointerLockElement === canvas || 
      document.webkitPointerLockElement === canvas) {
    pointerLocked = true;
  } else {
    pointerLocked = false;
  }
}

// Capturar movimento relativo do mouse (quando pointer lock está ativo)
canvas.addEventListener('mousemove', e => {
  if (pointerLocked) {
    // Usar movementX e movementY para movimento relativo
    mouseDeltaX = e.movementX || e.mozMovementX || e.webkitMovementX || 0;
    mouseDeltaY = e.movementY || e.mozMovementY || e.webkitMovementY || 0;
  } else {
    // Fallback: usar posição absoluta quando pointer lock não está ativo
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  }
});

canvas.addEventListener('mousedown', shoot);

/* LÓGICA DO JOGO */

function checkCollision(x, y) {
  // Verifica colisão com todas as paredes
  for (let w of WALLS) {
    if (x > w[0] && x < w[0] + w[2] && y > w[1] && y < w[1] + w[3]) {
      return true;
    }
  }
  return false;
}

function isVisible(viewer, target) {
  // Distância
  const dx = target.x - viewer.x;
  const dy = target.y - viewer.y;
  const dist = Math.hypot(dx, dy);

  if (dist > VIEW_DISTANCE) return false;

  // Visão 360 graus de perto (ouvido/proximidade)
  if (dist < PROXIMITY_VISION_RADIUS) return true;

  // Calcular ângulo para o alvo no mundo
  const angleToTarget = Math.atan2(dy, dx);
  
  // O campo de visão visual está sempre para cima na tela (-PI/2) porque o mapa gira.
  // O mapa gira por: rotation = -viewer.angle - PI/2
  // Quando rotacionamos o canvas, um ponto em angleToTarget no mundo aparece
  // em (angleToTarget - rotation) no sistema de coordenadas rotacionado.
  // Mas ctx.rotate() rotaciona o sistema de coordenadas, então precisamos
  // pensar ao contrário: o que está em -PI/2 na tela corresponde a qual ângulo no mundo?
  
  // Se rotacionamos por rotation, então um ponto que está em -PI/2 na tela
  // está em (-PI/2 + rotation) no mundo original.
  // Mas como estamos rotacionando o sistema de coordenadas (não os pontos),
  // a transformação é: worldAngle = screenAngle + rotation
  
  // Então, para que o campo de visão (que está em -PI/2 na tela) aponte para
  // o alvo, precisamos: angleToTarget ≈ -PI/2 + rotation
  // Ou: angleToTarget ≈ -PI/2 + (-viewer.angle - PI/2) = -viewer.angle - PI
  
  // Mas isso não parece certo. Vamos pensar de forma mais direta:
  // Transformar o ângulo do alvo para o espaço da tela (após rotação)
  // O mapa gira por: rotation = -viewer.angle - PI/2
  // Quando fazemos ctx.rotate(rotation), rotacionamos o sistema de coordenadas.
  // Para um ponto em angleToTarget no mundo original, após rotacionar o sistema por rotation,
  // ele aparece em (angleToTarget + rotation) no sistema rotacionado.
  // Teste: se angleToTarget = 0 (direita) e rotation = -PI/2, 
  //        screenAngle = 0 + (-PI/2) = -PI/2 (cima) ✓
  const worldRotation = -viewer.angle - Math.PI / 2;
  const screenAngle = angleToTarget + worldRotation;
  
  // Normalizar para o intervalo -PI a +PI
  let normalizedScreenAngle = screenAngle;
  while (normalizedScreenAngle <= -Math.PI) normalizedScreenAngle += Math.PI * 2;
  while (normalizedScreenAngle > Math.PI) normalizedScreenAngle -= Math.PI * 2;
  
  // Campo de visão sempre aponta para cima na tela (-PI/2)
  const fixedViewAngle = -Math.PI / 2;
  
  // Calcular diferença de ângulo
  let angleDiff = normalizedScreenAngle - fixedViewAngle;
  while (angleDiff <= -Math.PI) angleDiff += Math.PI * 2;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;

  // Verificar se está dentro do campo de visão
  return Math.abs(angleDiff) < FOV_ANGLE / 2;
}

function shoot() {
  if (!gameState.roundActive) return;

  const shooter = players[0]; // Nós

  // Calcular direção do tiro (na direção que o jogador está olhando)
  const shootDistance = SHOOT_DISTANCE;
  const shootEndX = shooter.x + Math.cos(shooter.angle) * shootDistance;
  const shootEndY = shooter.y + Math.sin(shooter.angle) * shootDistance;

  // Verificar se acertou alguém (raycast simples)
  players.forEach(p => {
    if (p.id !== 0 && p.team !== shooter.team && p.isAlive) {
      // Verifica se o inimigo está visível antes de permitir atirar
      if (!isVisible(shooter, p)) return;

      // Checagem de hit usando distância perpendicular à linha de tiro
      const dx = p.x - shooter.x;
      const dy = p.y - shooter.y;
      const distToPlayer = Math.hypot(dx, dy);
      
      // Calcular distância perpendicular do inimigo à linha de tiro
      const shootDirX = Math.cos(shooter.angle);
      const shootDirY = Math.sin(shooter.angle);
      const projLength = dx * shootDirX + dy * shootDirY;
      const perpDist = Math.hypot(dx - shootDirX * projLength, dy - shootDirY * projLength);
      
      // Se está próximo da linha de tiro e dentro do alcance
      if (perpDist < p.radius * 2 && projLength > 0 && projLength < shootDistance) {
        p.isAlive = false;
        checkWinCondition();
      }
    }
  });
}

function plantBomb() {
  const p = players[0];
  if (p.team !== TEAM_TR || !p.hasBomb) return;

  // Checar se está no Bomb A ou B
  let onSite = false;
  for (let key in BOMB_SITES) {
    let site = BOMB_SITES[key];
    if (p.x > site.x && p.x < site.x + site.w && p.y > site.y && p.y < site.y + site.h) {
      onSite = true;
    }
  }

  if (onSite && !gameState.bombPlanted) {
    gameState.bombPlanted = true;
    gameState.bombTimer = 45; // 45 segundos para explodir
    bombPosition = { x: p.x, y: p.y };
    p.hasBomb = false; // Dropou a bomba
    playSound('Bomb has been planted');
  }
}

function checkWinCondition() {
  const ctAlive = players.filter(p => p.team === TEAM_CT && p.isAlive).length;
  const trAlive = players.filter(p => p.team === TEAM_TR && p.isAlive).length;

  if (ctAlive === 0) endRound(TEAM_TR, 'Terrorists Win');
  if (trAlive === 0 && !gameState.bombPlanted) endRound(TEAM_CT, 'Counter-Terrorists Win');
}

function endRound(winner, message) {
  if (!gameState.roundActive) return;

  gameState.roundActive = false;

  if (winner === TEAM_CT) gameState.roundsCT++;
  else gameState.roundsTR++;

  updateScoreboard();

  overlay.innerText = message;
  overlay.style.color = winner === TEAM_CT ? COLOR_CT : COLOR_TR;
  overlay.style.display = 'block';

  if (gameState.roundsCT >= 13 || gameState.roundsTR >= 13) {
    setTimeout(() => alert('FIM DE JOGO! ' + message), 1000);
    return;
  }

  setTimeout(initRound, 3000);
}

function updateScoreboard() {
  document.getElementById('score-ct').innerText = gameState.roundsCT;
  document.getElementById('score-tr').innerText = gameState.roundsTR;
}

function playSound(text) {
  // Simulação de áudio via console ou TTS simples
  console.log('AUDIO: ' + text);
}

/* LOOP PRINCIPAL */
function update() {
  const player = players[0];

  // Movimento (relativo à direção que o jogador está olhando)
  let dx = 0,
    dy = 0;
  if (keys['w']) dy = -1; // Frente na tela
  if (keys['s']) dy = 1;  // Trás na tela
  if (keys['a']) dx = -1; // Esquerda na tela
  if (keys['d']) dx = 1;  // Direita na tela

  // Normalizar vetor
  if (dx !== 0 || dy !== 0) {
    const length = Math.hypot(dx, dy);
    dx /= length;
    dy /= length;
    
    // Transformar direção da tela para direção do mundo
    // A câmera está rotacionada por: camRot = -player.angle - PI/2
    // Para transformar a direção da tela para o mundo, rotacionamos pelo inverso
    const camRotInv = player.angle + Math.PI / 2;
    const dx_world = dx * Math.cos(camRotInv) - dy * Math.sin(camRotInv);
    const dy_world = dx * Math.sin(camRotInv) + dy * Math.cos(camRotInv);
    
    player.move(dx_world, dy_world);
  }

  // Rotação baseada no movimento relativo do mouse (pointer lock)
  if (pointerLocked && (mouseDeltaX !== 0 || mouseDeltaY !== 0)) {
    // Rotacionar baseado no movimento horizontal do mouse
    player.angle += mouseDeltaX * MOUSE_SENSITIVITY;
    
    // Normalizar ângulo
    while (player.angle > Math.PI) player.angle -= Math.PI * 2;
    while (player.angle <= -Math.PI) player.angle += Math.PI * 2;
    
    // Resetar deltas após processar
    mouseDeltaX = 0;
    mouseDeltaY = 0;
  }
  
  // Calcular posição do mouse no mundo para uso em outras funções (ex: tiro)
  // O mouse está sempre no centro da tela, então calculamos a direção "para frente"
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  
  // A direção "para frente" na tela é sempre para cima (0, -1)
  // Converter para o mundo usando a rotação da câmera
  const camRotInv = player.angle + Math.PI / 2;
  const dx_world = 0 * Math.cos(camRotInv) - (-FORWARD_DISTANCE) * Math.sin(camRotInv);
  const dy_world = 0 * Math.sin(camRotInv) + (-FORWARD_DISTANCE) * Math.cos(camRotInv);
  
  worldMouseX = player.x + dx_world;
  worldMouseY = player.y + dy_world;

  // Plantar Bomba
  if (keys['e']) {
    plantBomb();
  }

  // Timer do Round
  if (gameState.roundActive) {
    if (gameState.bombPlanted) {
      gameState.bombTimer -= 1 / 60;
      if (gameState.bombTimer <= 0) endRound(TEAM_TR, 'Target Bombed!');
    } else {
      gameState.timer -= 1 / 60;
      if (gameState.timer <= 0) endRound(TEAM_CT, 'Time Expired');
    }
  }
}

function draw() {
  const player = players[0];

  // Limpar Tela (Viewport)
  ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset transform
  ctx.fillStyle = '#111'; // Fundo fora do mapa
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // --- INICIO DRAW WORLD ---
  ctx.save();
  
  // Câmera Rotativa e Centralizada no Jogador
  // 1. Move para o centro da tela
  ctx.translate(canvas.width / 2, canvas.height / 2);
  
  // 2. Gira o mundo para que o jogador aponte para CIMA (-PI/2)
  // Se o jogador está virado para 'angle', giramos o mundo por '-angle - PI/2'
  const rotation = -player.angle - Math.PI / 2;
  ctx.rotate(rotation);
  
  // 3. Move o mundo para que o jogador fique na origem (0,0)
  ctx.translate(-player.x, -player.y);

  // 1. Desenhar Chão do Mapa
  ctx.fillStyle = '#252525';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Grid (opcional, ajuda na noção de movimento)
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for(let x = 0; x <= WORLD_WIDTH; x+=GRID_SIZE) { ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_HEIGHT); }
  for(let y = 0; y <= WORLD_HEIGHT; y+=GRID_SIZE) { ctx.moveTo(0, y); ctx.lineTo(WORLD_WIDTH, y); }
  ctx.stroke();


  // 2. Desenhar Bombsites
  ctx.globalAlpha = BOMBSITE_ALPHA;
  ctx.fillStyle = 'red';
  for (let key in BOMB_SITES) {
    let s = BOMB_SITES[key];
    ctx.fillRect(s.x, s.y, s.w, s.h);

    ctx.fillStyle = 'white';
    ctx.font = '30px Arial';
    ctx.fillText(s.label, s.x + 40, s.y + 60);
    ctx.fillStyle = 'red'; // Reset
  }
  ctx.globalAlpha = 1.0;

  // 3. Desenhar Mapa (Paredes)
  ctx.fillStyle = '#a0a0a0';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  WALLS.forEach(w => {
    ctx.fillRect(w[0], w[1], w[2], w[3]);
    ctx.strokeRect(w[0], w[1], w[2], w[3]);
  });

  // 4. Desenhar C4 Plantada
  if (gameState.bombPlanted) {
    ctx.fillStyle = Math.floor(Date.now() / 200) % 2 === 0 ? 'red' : 'yellow';
    ctx.beginPath();
    ctx.arc(bombPosition.x, bombPosition.y, BOMB_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Desenhar Jogadores (Com Lógica de Visibilidade)
  players.forEach(p => {
    // Sempre desenha o jogador local
    if (p === player) {
      p.draw();
      return;
    }

    // Aliados sempre visíveis
    if (p.team === player.team) {
      p.draw();
      return;
    }

    // Para inimigos, checar visibilidade
    if (isVisible(player, p)) {
      p.draw();
    }
  });
  
  ctx.restore();
  // --- FIM DRAW WORLD ---

  // 6. Efeito de Fog of War (Overlay)
  // Desenhamos um retângulo preto semi-transparente sobre toda a tela
  // E cortamos o campo de visão (sempre fixo no centro da tela)
  
  ctx.save();

  // Criar mascara
  ctx.fillStyle = `rgba(0, 0, 0, ${FOG_OF_WAR_OPACITY})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // "Recortar" a visão
  ctx.globalCompositeOperation = 'destination-out';
  
  // Salvar contexto para rotacionar o cone de visão
  ctx.save();
  
  // Campo de visão sempre fixo no centro da tela
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  
  ctx.translate(centerX, centerY);
  
  // Círculo de Proximidade (Visão 360)
  ctx.beginPath();
  ctx.arc(0, 0, PROXIMITY_VISION_RADIUS, 0, Math.PI * 2);
  ctx.fill();

  // Cone de Visão - sempre aponta para cima (norte)
  ctx.rotate(-Math.PI / 2); // -90 graus (para cima)
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, VIEW_DISTANCE, -FOV_ANGLE/2, FOV_ANGLE/2);
  ctx.closePath();
  // Suavizar bordas do cone seria ideal com gradiente, mas fill sólido funciona para recorte
  ctx.fill();

  ctx.restore(); // Restaura rotação do cone
  ctx.restore(); // Restaura composite operation

  // 7. Desenhar HUD de Timer (Interface)
  const displayTime = gameState.bombPlanted
    ? gameState.bombTimer.toFixed(1)
    : Math.floor(gameState.timer / 60) +
      ':' +
      Math.floor(gameState.timer % 60)
        .toString()
        .padStart(2, '0');

  const timerDiv = document.getElementById('timer');
  timerDiv.innerText = displayTime;
  if (gameState.bombPlanted) {
    timerDiv.style.color = 'red';
    timerDiv.innerText = '⚠️ ' + displayTime;
  } else {
    timerDiv.style.color = 'white';
  }
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

// Iniciar
initRound();
loop();
