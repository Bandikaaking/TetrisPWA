const canvas = document.getElementById('tetris');
const context = canvas.getContext('2d');

context.scale(20, 20); // Skálázás marad 20px / blokk

// --- Game State ---
let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let score = 0;

// ✅ MENTÉS: Betöltjük a mentett pénzt, vagy 100-ról indulunk
let coins = Number(localStorage.getItem("coins")) || 100;

let isPaused = false;
let gameMode = 'normal'; // 'normal' or 'endless'
let requestID;
let reviveTimerID;

const colors = [
    null, '#FF0D72', '#0DC2FF', '#0DFF72', '#F538FF', '#FF8E0D', '#FFE138', '#3877FF'
];

// ✅ NAGYOBB PÁLYA: 14 széles, 24 magas
const arena = createMatrix(14, 24);

const player = {
    pos: {x: 0, y: 0},
    matrix: null,
    score: 0,
};

// --- Core Logic ---

// ✅ LOOP FIX: Egyetlen helyen kezeljük az animációt
function startLoop() {
    cancelAnimationFrame(requestID); // Előző törlése
    lastTime = 0; 
    requestID = requestAnimationFrame(update);
}

function createMatrix(w, h) {
    const matrix = [];
    while (h--) {
        matrix.push(new Array(w).fill(0));
    }
    return matrix;
}

function createPiece(type) {
    if (type === 'I') return [[0, 1, 0, 0],[0, 1, 0, 0],[0, 1, 0, 0],[0, 1, 0, 0]];
    if (type === 'L') return [[0, 2, 0],[0, 2, 0],[0, 2, 2]];
    if (type === 'J') return [[0, 3, 0],[0, 3, 0],[3, 3, 0]];
    if (type === 'O') return [[4, 4],[4, 4]];
    if (type === 'Z') return [[5, 5, 0],[0, 5, 5],[0, 0, 0]];
    if (type === 'S') return [[0, 6, 6],[6, 6, 0],[0, 0, 0]];
    if (type === 'T') return [[0, 7, 0],[7, 7, 7],[0, 0, 0]];
}

function drawMatrix(matrix, offset) {
    matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                // Színes blokk
                context.fillStyle = colors[value];
                context.fillRect(x + offset.x, y + offset.y, 1, 1);
                
                // SVG hatás (fényesítés)
                context.fillStyle = 'rgba(255,255,255,0.2)';
                context.fillRect(x + offset.x + 0.1, y + offset.y + 0.1, 0.8, 0.3);
                
                // Keret
                context.lineWidth = 0.05;
                context.strokeStyle = 'rgba(0,0,0,0.5)';
                context.strokeRect(x + offset.x, y + offset.y, 1, 1);
            }
        });
    });
}

function draw() {
    context.fillStyle = '#000';
    context.fillRect(0, 0, canvas.width, canvas.height);
    drawMatrix(arena, {x: 0, y: 0});
    drawMatrix(player.matrix, player.pos);
}

function merge(arena, player) {
    player.matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                arena[y + player.pos.y][x + player.pos.x] = value;
            }
        });
    });
}

function rotate(matrix, dir) {
    for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < y; ++x) {
            [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
        }
    }
    if (dir > 0) matrix.forEach(row => row.reverse());
    else matrix.reverse();
}

function playerReset() {
    const pieces = 'ILJOTSZ';
    player.matrix = createPiece(pieces[pieces.length * Math.random() | 0]);
    player.pos.y = 0;
    player.pos.x = (arena[0].length / 2 | 0) - (player.matrix[0].length / 2 | 0);
    
    // Azonnali ütközés = Game Over
    if (collide(arena, player)) {
        startReviveSequence();
    }
}

function playerDrop() {
    player.pos.y++;
    if (collide(arena, player)) {
        player.pos.y--;
        merge(arena, player);
        playerReset();
        arenaSweep();
        updateScore();
    }
    dropCounter = 0;
}

function playerMove(dir) {
    player.pos.x += dir;
    if (collide(arena, player)) {
        player.pos.x -= dir;
    }
}

function playerRotate(dir) {
    const pos = player.pos.x;
    let offset = 1;
    rotate(player.matrix, dir);
    while (collide(arena, player)) {
        player.pos.x += offset;
        offset = -(offset + (offset > 0 ? 1 : -1));
        if (offset > player.matrix[0].length) {
            rotate(player.matrix, -dir);
            player.pos.x = pos;
            return;
        }
    }
}

function collide(arena, player) {
    const m = player.matrix;
    const o = player.pos;
    for (let y = 0; y < m.length; ++y) {
        for (let x = 0; x < m[y].length; ++x) {
            if (m[y][x] !== 0 &&
               (arena[y + o.y] && arena[y + o.y][x + o.x]) !== 0) {
                return true;
            }
        }
    }
    return false;
}

function arenaSweep() {
    let rowCount = 1;
    outer: for (let y = arena.length - 1; y > 0; --y) {
        for (let x = 0; x < arena[y].length; ++x) {
            if (arena[y][x] === 0) {
                continue outer;
            }
        }
        // Nagyobb pálya esetén a szélesség 14
        const row = arena.splice(y, 1)[0].fill(0);
        arena.unshift(row);
        ++y;

        score += rowCount * 10;
        
        if (gameMode === 'endless') {
            coins += rowCount;
            updateCoins();
        }
        
        rowCount *= 2;
    }
}

function updateScore() {
    document.getElementById('score').innerText = score;
    if (gameMode === 'normal') {
        dropInterval = Math.max(100, 1000 - (score / 2));
    }
}

function updateCoins() {
    // ✅ MENTÉS LocalStorage-be
    localStorage.setItem("coins", coins);
    document.getElementById('coins').innerText = coins;
}

function update(time = 0) {
    if (isPaused) return;

    const deltaTime = time - lastTime;
    lastTime = time;

    dropCounter += deltaTime;
    if (dropCounter > dropInterval) {
        playerDrop();
    }

    draw();
    requestID = requestAnimationFrame(update);
}

// --- Inputs ---

document.addEventListener('keydown', event => {
    if (isPaused) return; // ✅ BUG FIX: Nincs input ha pause van
    if (event.keyCode === 37) playerMove(-1);
    else if (event.keyCode === 39) playerMove(1);
    else if (event.keyCode === 40) playerDrop();
    else if (event.keyCode === 81) playerRotate(-1);
    else if (event.keyCode === 87) playerRotate(1);
});

// Touch controls
let touchStartX = 0;
let touchStartY = 0;

canvas.addEventListener('touchstart', e => {
    if (isPaused) return; // ✅ BUG FIX
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
}, {passive: false});

canvas.addEventListener('touchend', e => {
    if (isPaused) return; // ✅ BUG FIX
    e.preventDefault(); 
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    
    const diffX = touchEndX - touchStartX;
    const diffY = touchEndY - touchStartY;

    if (Math.abs(diffX) < 10 && Math.abs(diffY) < 10) {
        playerRotate(1); // Tap
    } else {
        if (Math.abs(diffX) > Math.abs(diffY)) {
            // Swipe
            if (diffX > 30) playerMove(1);
            else if (diffX < -30) playerMove(-1);
        } else {
            if (diffY > 30) {
                playerDrop(); playerDrop(); // Swipe Down
            }
        }
    }
}, {passive: false});

// --- UI / Store / Game State Logic ---

function startGame(mode) {
    gameMode = mode;
    score = 0;
    
    // Törlés (most már dinamikus mérettel)
    arena.forEach(row => row.fill(0));
    
    playerReset();
    updateScore();
    updateCoins();
    dropInterval = 1000;
    
    document.getElementById('title-screen').classList.add('hidden'); // Csak hidden class
    document.getElementById('game-over-screen').classList.add('hidden');
    document.getElementById('game-ui').classList.remove('hidden');
    
    isPaused = false;
    startLoop(); // ✅ Biztonságos indítás
}

function startReviveSequence() {
    cancelAnimationFrame(requestID);
    isPaused = true;
    
    if (gameMode === 'endless') {
        const goScreen = document.getElementById('game-over-screen');
        goScreen.classList.remove('hidden');
        document.getElementById('revive-container').classList.remove('hidden');
        document.getElementById('final-stats').classList.add('hidden');
        
        let seconds = 10;
        const timerDisplay = document.getElementById('timer-display');
        timerDisplay.innerText = seconds;
        
        reviveTimerID = setInterval(() => {
            seconds--;
            timerDisplay.innerText = seconds;
            if (seconds <= 0) {
                finalizeGameOver();
            }
        }, 1000);
    } else {
        finalizeGameOver();
    }
}

function finalizeGameOver() {
    clearInterval(reviveTimerID);
    document.getElementById('revive-container').classList.add('hidden');
    document.getElementById('final-stats').classList.remove('hidden');
    document.getElementById('game-over-screen').classList.remove('hidden');
    document.getElementById('go-title').innerText = "Game Over";
}

function attemptRevive() {
    if (coins >= 40) {
        coins -= 40;
        updateCoins();
        clearInterval(reviveTimerID);
        document.getElementById('game-over-screen').classList.add('hidden');
        
        // ✅ REVIVE FIX: Az alsó 10 sort töröljük, ahol a blokkok vannak
        // arena.length - 10-től a végéig
        for (let y = arena.length - 10; y < arena.length; y++) {
             arena[y].fill(0);
        }
        
        isPaused = false;
        playerReset();
        startLoop(); // ✅ Biztonságos indítás
    } else {
        alert("Nincs elég pénz! / Not enough coins");
    }
}

function resetGame() {
    document.getElementById('game-over-screen').classList.add('hidden');
    document.getElementById('game-ui').classList.add('hidden');
    document.getElementById('title-screen').classList.remove('hidden');
}

function toggleStore() {
    const store = document.getElementById('store-overlay');
    
    if (store.classList.contains('hidden')) {
        isPaused = true;
        cancelAnimationFrame(requestID); // CPU kímélés
        store.classList.remove('hidden');
    } else {
        store.classList.add('hidden');
        // Ha épp játékban vagyunk (nem a menüben), akkor folytatás
        if (document.getElementById('title-screen').classList.contains('hidden')) {
             isPaused = false;
             startLoop(); // ✅ Biztonságos indítás
        }
    }
}

function buyPowerup(type, cost) {
    if (coins >= cost) {
        coins -= cost;
        updateCoins();
        
        if (type === 'removeRow') {
            // Alsó sor törlése
            arena.pop();
            arena.unshift(new Array(14).fill(0)); // 14 széles üres sor
            draw();
        } else if (type === 'slowDown') {
            dropInterval += 200; 
        }
        
        alert("Sikeres vásárlás!");
    } else {
        alert("Nincs elég pénz!");
    }
}

// ✅ EXTRA: Mobil háttérbe tétel kezelés
document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
        isPaused = true;
        cancelAnimationFrame(requestID);
    } else {
        // Ha visszajövünk, és épp ment a játék (a store és a menü hidden), akkor mehet tovább
        // De egyszerűbb, ha pause-ban marad, és a felhasználó kattint
        // Mostani logika: automatikusan nem indul újra, csak ha a játékos interaktál, de a loop-ot leállítottuk.
    }
});