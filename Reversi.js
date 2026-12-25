(function () {
    // One game per copy of this script, so several boards on a page don't share a game.
    let reversiGame = null;
    /**
     * Banter Reversi (Othello) Embed Script
     * A fully synced multiplayer Reversi game for Banter.
     */

    // --- Configuration ---
    const config = {
        boardPosition: [0, 1.1, -2],
        boardRotation: [0, 0, 0],
        boardScale: [1, 1, 1],
        instance: window.location.href.split('?')[0],
        hideUI: false,
        turnCooldown: 5, // Seconds before the same person can move for the other side; 0 = off
        lockTimeout: 90, // Seconds a seated player can leave their turn before others can take the seat; 0 = off
        cullDistance: 20, // Metres from the game beyond which it switches itself off; 0 = always on
        volume: 0.4, // Sound effect volume, 0-1; 0 = no sounds
        soundNear: 2.5, // Metres from the game where sounds are at full volume
        soundFar: 10, // Metres from the game where sounds fade out completely
        hideBoard: false,
        useCustomModels: true,
        lighting: 'lit',
        addLights: false
    };

    const PIECE_MODELS = {
        1: 'DiscDarkestGrey.glb', // Black
        2: 'DiscGrey.glb',        // White
        'highlight': 'DiscGreen.glb' // Valid move hint potentially? Or just tile highlight.
    };

    // Helper to parse Vector3 from string
    const parseVector3 = (str, defaultVal) => {
        if (!str) return defaultVal;
        const s = str.trim();
        if (/\s/.test(s)) {
            const parts = s.split(/\s+/).map(Number); // (any run of spaces between the numbers)
            if (parts.length === 3 && parts.slice(0, 3).every(Number.isFinite)) return [parts[0], parts[1], parts[2]];
        } else {
            const val = parseFloat(s);
            if (!isNaN(val)) return [val, val, val];
        }
        return defaultVal;
    };

    // Parse URL params or script attributes from this script tag immediately
    const currentScript = document.currentScript;
    const scriptSrc = currentScript ? currentScript.src : null;

    if (currentScript) {
        const getParam = (name, defaultValue) => {
            if (!currentScript) return defaultValue;
            
            const getFromURL = (key) => {
                try {
                    const base = typeof window !== 'undefined' ? window.location.href : 'http://localhost';
                    const url = new URL(currentScript.src, base);
                    const params = new URLSearchParams(url.search);
                    if (params.has(key)) return params.get(key);
                    const lowerKey = key.toLowerCase();
                    for (const [pKey, pVal] of params.entries()) {
                        if (pKey.toLowerCase() === lowerKey) {
                            return pVal;
                        }
                    }
                } catch (e) {}
                return null;
            };

            const getFromScriptTag = (key) => {
                try {
                    if (currentScript.hasAttribute(key)) {
                        return currentScript.getAttribute(key);
                    }
                    const lowerKey = key.toLowerCase();
                    if (currentScript.hasAttribute(lowerKey)) {
                        return currentScript.getAttribute(lowerKey);
                    }
                    const datasetKey = key.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
                    if (currentScript.dataset && currentScript.dataset[datasetKey] !== undefined) {
                        return currentScript.dataset[datasetKey];
                    }
                } catch (e) {}
                return null;
            };

            const keys = [name];
            const aliases = {
                boardPosition: ['position', 'board-position'],
                boardRotation: ['rotation', 'board-rotation'],
                boardScale: ['scale', 'board-scale'],
                hideUI: ['hide-ui'],
                turnCooldown: ['turn-cooldown'],
                lockTimeout: ['lock-timeout', 'seat-timeout', 'idle-timeout'],
                cullDistance: ['cull-distance', 'render-distance'],
                volume: ['sound-volume'],
                soundNear: ['sound-near'],
                soundFar: ['sound-far'],
                hideBoard: ['hide-board'],
                useCustomModels: ['use-custom-models'],
                addLights: ['add-lights'],
                useAOBaking: ['use-ao-baking'],
                boardSize: ['board-size'],
                piecesOpacity: ['pieces-opacity'],
                scoreboardPosition: ['scoreboard-position'],
                scoreboardRotation: ['scoreboard-rotation'],
                scoreboardScale: ['scoreboard-scale']
            };

            if (aliases[name]) {
                aliases[name].forEach(alias => {
                    if (!keys.includes(alias)) keys.push(alias);
                });
            }

            for (const key of keys) {
                const val = getFromURL(key);
                if (val !== null && val.trim() !== '') return val.trim(); // (an empty setting keeps the default)
            }
            for (const key of keys) {
                const val = getFromScriptTag(key);
                if (val !== null && val.trim() !== '') return val.trim(); // (an empty setting keeps the default)
            }

            return defaultValue;
        };

        config.hideUI = getParam('hideUI', String(config.hideUI)) === 'true';
        config.turnCooldown = parseFloat(getParam('turnCooldown', String(config.turnCooldown)));
        if (isNaN(config.turnCooldown)) config.turnCooldown = 5;
        config.lockTimeout = parseFloat(getParam('lockTimeout', String(config.lockTimeout)));
        if (isNaN(config.lockTimeout)) config.lockTimeout = 90;
        config.cullDistance = parseFloat(getParam('cullDistance', String(config.cullDistance)));
        if (isNaN(config.cullDistance)) config.cullDistance = 20;
        config.volume = parseFloat(getParam('volume', String(config.volume)));
        if (isNaN(config.volume)) config.volume = 0.4;
        config.soundNear = parseFloat(getParam('soundNear', String(config.soundNear)));
        if (isNaN(config.soundNear)) config.soundNear = 2.5;
        config.soundFar = parseFloat(getParam('soundFar', String(config.soundFar)));
        if (isNaN(config.soundFar)) config.soundFar = 10;
        config.hideBoard = getParam('hideBoard', String(config.hideBoard)) === 'true';
        config.instance = getParam('instance', config.instance);
        config.useCustomModels = getParam('useCustomModels', String(config.useCustomModels)) === 'true';
        config.lighting = getParam('lighting', config.lighting);
        // 'lit' is a true/false switch (a checkbox in the snippet editor); it overrides 'lighting'.
        const litParam = getParam('lit', null);
        if (litParam !== null) config.lighting = litParam === 'true' ? 'lit' : 'unlit';
        config.addLights = getParam('addLights', String(config.addLights)) !== 'false';

        config.boardScale = parseVector3(getParam('boardScale'), config.boardScale);
        config.boardPosition = parseVector3(getParam('boardPosition'), config.boardPosition);
        config.boardRotation = parseVector3(getParam('boardRotation'), config.boardRotation);

        config.scoreboardPosition = parseVector3(getParam('scoreboardPosition'), null);
        // 0 0 0 means automatic (the turn sign's default spot)
        if (config.scoreboardPosition && config.scoreboardPosition.every(n => n === 0)) config.scoreboardPosition = null;
        config.scoreboardRotation = parseVector3(getParam('scoreboardRotation'), null);
        config.scoreboardScale = parseVector3(getParam('scoreboardScale'), null);
    }

    function getModelUrl(modelName) {
        try {
            if (scriptSrc) {
                return new URL(`../Models/${modelName}`, scriptSrc).href;
            }
        } catch (e) { console.error("Error resolving model URL:", e); }
        return `../Models/${modelName}`;
    }

    // --- Reversi Game Logic ---
    class ReversiGame {
        constructor() {
            this.rows = 8;
            this.cols = 8;
            this.reset();
        }

        reset() {
            // 0 = Empty, 1 = Black, 2 = White
            this.board = Array(this.rows).fill(null).map(() => Array(this.cols).fill(0));
            
            // Initial setup: Center 4 pieces
            this.board[3][3] = 2; // White
            this.board[3][4] = 1; // Black
            this.board[4][3] = 1; // Black
            this.board[4][4] = 2; // White

            this.currentPlayer = 1; // Black moves first
            this.winner = null;
            this.gameOver = false;
            this.skippedTurn = false;
        }

        // Check if a move at (row, col) captures any opponent pieces
        getCaptures(row, col, player) {
            if (this.board[row][col] !== 0) return [];

            const opponent = player === 1 ? 2 : 1;
            const captures = [];
            const directions = [
                [-1, -1], [-1, 0], [-1, 1],
                [0, -1],           [0, 1],
                [1, -1],  [1, 0],  [1, 1]
            ];

            for (const [dr, dc] of directions) {
                let r = row + dr;
                let c = col + dc;
                const potential = [];

                // Walk in direction while we see opponent pieces
                while (r >= 0 && r < this.rows && c >= 0 && c < this.cols && this.board[r][c] === opponent) {
                    potential.push([r, c]);
                    r += dr;
                    c += dc;
                }

                // If we ended on our own piece and captured something in between
                if (r >= 0 && r < this.rows && c >= 0 && c < this.cols && this.board[r][c] === player && potential.length > 0) {
                    captures.push(...potential);
                }
            }
            return captures;
        }

        hasValidMoves(player) {
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    if (this.getCaptures(r, c, player).length > 0) return true;
                }
            }
            return false;
        }

        makeMove(row, col) {
            if (this.gameOver) return false;

            const captures = this.getCaptures(row, col, this.currentPlayer);
            if (captures.length === 0) return false;

            // Place piece
            this.board[row][col] = this.currentPlayer;

            // Flip captured pieces
            for (const [r, c] of captures) {
                this.board[r][c] = this.currentPlayer;
            }

            this.endTurn();
            return true;
        }

        endTurn() {
            const nextPlayer = this.currentPlayer === 1 ? 2 : 1;

            if (this.hasValidMoves(nextPlayer)) {
                this.currentPlayer = nextPlayer;
                this.skippedTurn = false;
            } else {
                // Next player has no moves
                if (this.hasValidMoves(this.currentPlayer)) {
                    // Current player goes again
                    console.log(`Player ${nextPlayer} has no moves. Player ${this.currentPlayer} goes again.`);
                    this.skippedTurn = true;
                } else {
                    // Neither player can move -> Game Over
                    this.gameOver = true;
                    this.calculateWinner();
                }
            }

            // Also check if board is full
            if (!this.gameOver) {
                let full = true;
                for (let r = 0; r < this.rows; r++) {
                    for (let c = 0; c < this.cols; c++) {
                        if (this.board[r][c] === 0) {
                            full = false;
                            break;
                        }
                    }
                }
                if (full) {
                    this.gameOver = true;
                    this.calculateWinner();
                }
            }
        }

        calculateWinner() {
            let black = 0, white = 0;
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    if (this.board[r][c] === 1) black++;
                    else if (this.board[r][c] === 2) white++;
                }
            }
            if (black > white) this.winner = 1;
            else if (white > black) this.winner = 2;
            else this.winner = 'draw';
            console.log(`Game Over. Black: ${black}, White: ${white}. Winner: ${this.winner}`);
        }

        getState() {
            return {
                board: this.board,
                currentPlayer: this.currentPlayer,
                winner: this.winner,
                gameOver: this.gameOver,
                skippedTurn: !!this.skippedTurn
            };
        }

        loadState(state) {
            this.board = state.board;
            this.currentPlayer = state.currentPlayer;
            this.winner = state.winner;
            this.gameOver = state.gameOver;
            this.skippedTurn = !!state.skippedTurn;
        }
    }

    // --- Banter Visuals ---
    const COLORS = {
        board: '#1E7A46',    // Felt green squares
        boardBase: '#0E2016', // Shows through the gaps between squares as grid lines
        frame: '#4A2C16',    // Wooden frame round the board
        crown: '#F2C230',    // Gold crown on the winner's discs
        black: '#111111',
        white: '#EEEEEE',
        valid: '#50ABF2',    // Blue hint for valid moves
        lastMove: '#FF3B30', // Dot on the disc placed last
        selected: '#76F250'  // Green highlight (not strictly used in Reversi click-to-place)
    };

    function hexToVector4(hex, alpha = 1.0) {
        let c = hex.substring(1);
        if (c.length === 3) c = c.split('').map(x => x + x).join('');
        const num = parseInt(c, 16);
        return new BS.Vector4(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255, alpha);
    }

    const state = {
        shown: false, // whether the board exists: it is deleted while the player is far away
        tiles: {},
        pieces: {}, // Map "row_col" -> GameObject
        models: {}, // Map "row_col" -> { 1: black model, 2: white model } (custom models)
        crowns: {},
        boardRoot: null,
        piecesRoot: null,
        isSyncing: false,
        tileSize: 0.5,
        boardSize: 8,
        offset: 0,
        syncLock: false,
        pendingSync: false
    };
    state.offset = (state.boardSize * state.tileSize) / 2 - (state.tileSize / 2);

    // The board (not the panel), built whenever the player comes near: see createGamePanel.
    async function buildBoard() {

        state.boardRoot = await new BS.GameObject("ReversiBoardRoot").Async();
        
        let t = await state.boardRoot.AddComponent(new BS.Transform());
        t.position = config.boardPosition;
        t.localEulerAngles = config.boardRotation;
        t.localScale = config.boardScale;

        // Add lights if lit
        if (config.lighting === 'lit' && config.addLights) {
            const lightGO = await new BS.GameObject("Reversi_DirectionalLight");
            await lightGO.SetParent(state.boardRoot, false);
            let lightTrans = await lightGO.AddComponent(new BS.Transform());
            lightTrans.localPosition = new BS.Vector3(0, 5, -5);
            lightTrans.localEulerAngles = new BS.Vector3(45, 0, 0);
            await lightGO.AddComponent(new BS.Light(1, new BS.Vector4(1, 1, 1, 1), 1, 0.1));
        }

        // Create Pieces Root
        state.piecesRoot = await new BS.GameObject("PiecesRoot").Async();
        await state.piecesRoot.SetParent(state.boardRoot, false);
        await state.piecesRoot.AddComponent(new BS.Transform());

        // Create Board Tiles (Lazy setup for pieces)
        await setupGrid();
    }

    async function setupScene() {
        console.log("Reversi: Setup Scene Started");
        panel = createGamePanel({
            optimistic: true, // the board changes before the write goes out
            blank: () => new ReversiGame().getState(), // the opening position, for a game with nothing saved yet
            // A move of ours that never came back: show the saved game again (the board was already changed
            // here), or the opening position if nothing is saved. Going back isn't a move, so it gets no
            // last-move marker or move sound.
            onLost: () => {
                const s = BS.BanterScene.GetInstance().spaceState;
                const val = (s.public && s.public[`reversi_game_${config.instance}`]) || (s.protected && s.protected[`reversi_game_${config.instance}`]);
                let data = null;
                try { data = val ? JSON.parse(val) : null; } catch (e) { console.error(e); }
                rollingBack = true;
                state.syncingId = null; // (nothing of ours is on its way to wait for)
                loadLastMove(data);
                if (data) reversiGame.loadState(data); else reversiGame.reset();
                panel.load(data);
                syncBoard();
            },
            title: "Reversi",
            key: `reversi_game_${config.instance}`,
            root: () => state.boardRoot,
            buildBoard,
            clearBoard: () => {
                drawGen++; // a draw still running stops (see fresh)
                state.boardRoot = state.piecesRoot = lastMoveMarker = lastMoveMaking = null;
                state.tiles = {};
                state.pieces = {};
                state.models = {};
                state.crowns = {};
            },
            redraw: syncBoard,
            drawn: async () => { while (state.syncLock) await new Promise(r => setTimeout(r, 50)); },
            centre: config.boardPosition,
            sides: [
                { id: 1, label: 'BLACK', bg: '#262626', fg: '#ffffff' },
                { id: 2, label: 'WHITE', bg: '#ffffff', fg: '#111111' }
            ],
            turn: () => reversiGame.gameOver ? null : reversiGame.currentPlayer,
            status: turnStatusText,
            resetFreely: () => reversiGame.gameOver || reversiGame.board.flat().filter(c => c !== 0).length <= 4,
            reset: () => { reversiGame.reset(); syncState(); },
            getState: () => reversiGame.getState(),
            ai: { levels: ['easy', 'medium', 'hard'], play: playAI },
            position: [0, 1, 0],
            scale: 0.24
        });

        setupListeners();
        
        // Initial Sync
        checkForExistingState();
        await panel.start();
    }

    // A dark base under the squares (the gaps between them read as grid lines), a wooden frame,
    // and the four small dots of a classic Othello board.
    async function createBoardBase() {
        const span = state.boardSize * state.tileSize;
        const rail = 0.18;
        const box = (dims, color, pos) => createBanterObject(state.boardRoot, BS.GeometryType.BoxGeometry, dims, color, pos);
        await box({ width: span, height: 0.1, depth: span }, COLORS.boardBase, new BS.Vector3(0, -0.012, 0));
        const edge = span / 2 + rail / 2;
        await box({ width: span + rail * 2, height: 0.14, depth: rail }, COLORS.frame, new BS.Vector3(0, 0, edge));
        await box({ width: span + rail * 2, height: 0.14, depth: rail }, COLORS.frame, new BS.Vector3(0, 0, -edge));
        await box({ width: rail, height: 0.14, depth: span }, COLORS.frame, new BS.Vector3(edge, 0, 0));
        await box({ width: rail, height: 0.14, depth: span }, COLORS.frame, new BS.Vector3(-edge, 0, 0));
        const dot = state.tileSize * 2;
        for (const x of [-dot, dot]) {
            for (const z of [-dot, dot]) {
                await createBanterObject(state.boardRoot, BS.GeometryType.CylinderGeometry,
                    { radius: 0.045, height: 0.104 }, COLORS.boardBase, new BS.Vector3(x, 0, z));
            }
        }
    }

    // A small gold crown: an open band with five points round its top edge.
    // Objects made while the board is deleted (a draw still running when the player walked away) are deleted
    // at once, and the draw that made them stops: it would otherwise work on the cleared board (see clearBoard).
    let drawGen = 0;
    const STALE = new Error("board deleted");
    function fresh(gen, obj) {
        if (gen === drawGen) return obj;
        try { if (obj) obj.Destroy(); } catch (e) { }
        throw STALE;
    }

    async function createCrown(pos) {
        const gen = drawGen; // (see fresh)
        const crown = await new BS.GameObject("Crown").Async();
        await crown.SetParent(state.piecesRoot, false);
        const t = await crown.AddComponent(new BS.Transform());
        t.localPosition = pos;

        const radius = 0.12;
        const band = await new BS.GameObject("Band").Async();
        await band.SetParent(crown, false);
        const bt = await band.AddComponent(new BS.Transform());
        bt.localPosition = new BS.Vector3(0, 0.025, 0);
        await band.AddComponent(new BS.BanterGeometry(
            BS.GeometryType.CylinderGeometry, null, 1, 0.05, 1, 1, 1, 1,
            radius, 32, 0, 6.283185, 0, 6.283185, 8, true, radius, radius
        ));
        const shader = config.lighting === 'lit' ? "Standard" : "Unlit/Diffuse";
        await band.AddComponent(new BS.BanterMaterial(shader, "", hexToVector4(COLORS.crown), BS.MaterialSide.Double, false));

        // Each point is a thin square turned 45 degrees into a diamond, facing outwards
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            const point = await createBanterObject(crown, BS.GeometryType.BoxGeometry,
                { width: 0.05, height: 0.05, depth: 0.012 }, COLORS.crown,
                new BS.Vector3(Math.sin(a) * radius, 0.06, Math.cos(a) * radius));
            point.GetComponent(BS.ComponentType.Transform).localEulerAngles = new BS.Vector3(0, a * 180 / Math.PI, 45);
        }
        return fresh(gen, crown);
    }

    async function setupGrid() {
        const size = state.tileSize;
        if (!config.hideBoard) await createBoardBase();
        // Parallelize tile creation
        const tilePromises = [];
        
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                tilePromises.push((async () => {
                    const squareId = `${r}_${c}`;
                    const xPos = (c * size) - state.offset;
                    const zPos = (r * size) - state.offset;

                    // Tile needs unique material for valid move highlighting
                    if (!config.hideBoard) {
                        const tile = await createBanterObject(
                            state.boardRoot,
                            BS.GeometryType.BoxGeometry,
                            { width: 0.48, height: 0.1, depth: 0.48 }, // visual dims
                            COLORS.board,
                            new BS.Vector3(xPos, 0, zPos),
                            true, // hasCollider
                            1.0, // opacity
                            { width: 0.5, height: 0.1, depth: 0.5 }, // collider dims
                            `tile_${squareId}` // cacheBust
                        );
                        tile.name = `Tile_${squareId}`;
                        tile.On('click', () => handleSquareClick(r, c));
                        state.tiles[squareId] = tile;
                    } else {
                        // Invisible collider if board invisible
                        const tile = await createBanterObject(
                            state.boardRoot,
                            BS.GeometryType.BoxGeometry,
                            { width: 0.5, height: 0.1, depth: 0.5 }, 
                            COLORS.board,
                            new BS.Vector3(xPos, 0, zPos),
                            true, 
                            0.0, // Invisible
                            null,
                            `tile_${squareId}`
                        );
                        tile.On('click', () => handleSquareClick(r, c));
                        state.tiles[squareId] = tile;
                    }

                    // Lazy Instantiation: don't create pieces yet
                    state.pieces[squareId] = null; 
                    state.models[squareId] = null;
                    state.crowns[squareId] = null;
                })());
            }
        }
        await Promise.all(tilePromises);
    }

    function getGeoArgs(type, dims) {
        // Defaults: width=1, height=1, depth=1, segments=24, radius=0.5
        const w = dims.width || 1;
        const h = dims.height || 1;
        const d = dims.depth || 1;
        const r = dims.radius || 0.5;

        // We only need to pass arguments up to what is required for the specific geometry.
        // Box: type, null, w, h, d (5 args)
        // Circle/Sphere: need radius (9th arg)

        if (type === BS.GeometryType.BoxGeometry) {
            return [type, null, w, h, d];
        } else if (type === BS.GeometryType.SphereGeometry) {
            // Sphere specific args for smoothness (based on CheckersExample)
            const PI2 = 6.283185;
            return [
                type, null, w, h, d,
                24, 16, 1, // widthSeg, heightSeg, depthSeg
                r, 24, // radius, segments
                0, PI2, 0, PI2,
                8, false,
                r, r
            ];
        } else {
            // For Cylinder, Sphere, Circle, etc that likely need radius or segments.
            // Arguments: type, param, w, h, d, wSeg, hSeg, dSeg, radius, segments
            // Cylinder needs radiusTop/Bottom (args 16, 17) to respect size.
            const PI2 = 6.283185;
            return [
                type, null, w, h, d,
                1, 1, 1,
                r, 24,
                0, PI2, 0, PI2,
                8, false,
                r, r // radiusTop, radiusBottom
            ];
        }
    }

    async function createBanterObject(parent, type, dims, colorHex, pos, hasCollider = false, opacity = 1.0, colliderDims = null, cacheBust = null) {
        const gen = drawGen; // (see fresh)
        const obj = await new BS.GameObject("Geo").Async();
        try { await obj.SetParent(parent, false); }
        catch (e) { try { obj.Destroy(); } catch (_) { } throw e; } // not under any root, so nothing else would remove it

        let t = await obj.AddComponent(new BS.Transform());
        if (pos) t.localPosition = pos;

        const fullArgs = getGeoArgs(type, dims);
        await obj.AddComponent(new BS.BanterGeometry(...fullArgs));

        const color = hexToVector4(colorHex, opacity);

        const shader = opacity < 1.0 ? "Unlit/DiffuseTransparent" : (config.lighting === 'lit' ? "Standard" : "Unlit/Diffuse");
        // Use cacheBust to create unique material instance for objects that need dynamic colors
        await obj.AddComponent(new BS.BanterMaterial(shader, "", color, BS.MaterialSide.Front, false, cacheBust || ""));

        if (hasCollider) {
            const cDims = colliderDims || dims;
            let colSize = new BS.Vector3(cDims.width || 1, cDims.height || 1, cDims.depth || 1);
            await obj.AddComponent(new BS.BoxCollider(true, new BS.Vector3(0, 0, 0), colSize));
            await obj.SetLayer(5);
        }

        return fresh(gen, obj);
    }

    async function createCustomPiece(parent, player, pos) {
        const gen = drawGen; // (see fresh)
        let modelName;
        if (player === 1) modelName = PIECE_MODELS[1];
        else if (player === 2) modelName = PIECE_MODELS[2];
        else modelName = 'Crown.glb';

        if (!modelName) return null;

        const piece = await new BS.GameObject(`CustomPiece_${player}`).Async();
        const url = getModelUrl(modelName);
        
        try {
            await piece.SetParent(parent, false);
            const t = await piece.AddComponent(new BS.Transform());
            if (pos) t.localPosition = pos;
            await piece.AddComponent(new BS.BanterGLTF(url, false, false, false, false, false, false));

            // Add material for interactivity/lighting (though we might not change color of GLB directly if textured)
            // But we can.
            const shader = config.lighting === 'lit' ? "Standard" : "Unlit/Diffuse";
            
            // Reversi pieces: Black is Black, White is White.
            // If using custom models, they should be textured.
            // We can add a material to affect them if needed, or rely on GLB textures.
            // BUt we want 'lit' shader if config says so.
            // Since we can't easily replace shaders on GLB without traversing, maybe we just trust the GLB or add simple mat.
            // Let's force a material if we want to control lighting, but keep white color so texture shows?
            // Actually, for BanterGLTF, adding a material usually applies to the whole object.
            
            // For simple discs (Black/White), we can just set the color if we want.
            const colorHex = (player === 1) ? COLORS.black : COLORS.white;
            await piece.AddComponent(new BS.BanterMaterial(shader, "", hexToVector4(colorHex), BS.MaterialSide.Front, false));

            t.localScale = new BS.Vector3(0.18, 0.18, 0.18); // Matches Checkers for 0.5 grid
            t.localEulerAngles = new BS.Vector3(0, 0, 0);    // Flat rotation 
            
            piece.currentType = player; // Tag immediately on creation 
        } catch (glbErr) {
            // Don't keep a half-made piece: the caller leaves its slot empty, so a later sync tries again.
            console.error(`Failed to load GLTF for player ${player}:`, glbErr);
            try { piece.Destroy(); } catch (e) { }
            return null;
        }

        return fresh(gen, piece);
    }

    const SOUND_FILES = { place: 3, flip: 3, pass: 1, win: 1, draw: 1, reset: 1 }; // name: number of takes

    // --- Sounds ---
    // Short sound effects for moves, captures, wins and resets. Each client works out what changed
    // between two game states and plays the matching sound, so everyone hears every move. Joining is
    // silent, and our own move echoed back by the space only plays once. The files are in Sounds/
    // next to this script (made by sound-tools/make_sounds.py). `volume` (0-1) sets the level;
    // 0 turns sounds off.
    const MUTE_KEY = 'banterGames_muted_reversi';
    const sounds = { files: SOUND_FILES, cache: {}, live: false, prev: null, prevKey: null, muted: false };
    try { sounds.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { }

    function soundAudio(file) {
        let a = sounds.cache[file];
        if (!a) {
            a = sounds.cache[file] = new Audio(new URL(`Sounds/${file}.ogg`, scriptSrc || window.location.href).href);
            a.preload = 'auto';
        }
        return a;
    }

    // `name` is a key of SOUND_FILES; ones with several takes pick one at random.
    function playSound(name, delayMs = 0) {
        if (!(config.volume > 0) || sounds.muted) return;
        const volume = config.volume * distanceGain(config.boardPosition, config.soundNear, config.soundFar);
        if (volume < 0.005) return; // too far away to hear
        const takes = sounds.files[name] || 1;
        const file = takes > 1 ? name + (1 + Math.floor(Math.random() * takes)) : name;
        setTimeout(() => {
            try {
                const audio = soundAudio(file).cloneNode();
                audio.volume = Math.min(1, volume);
                audio.play().catch(() => {});
            } catch (e) { }
        }, delayMs);
    }

    // Set while the board goes back to the saved game after a lost move (see onLost).
    let rollingBack = false;
    // Call after every state change; repeats of the same state are ignored.
    function soundForState() {
        try { soundForStateInner(); } finally { rollingBack = false; }
    }
    function soundForStateInner() {
        let next;
        try { next = soundSnapshot(); } catch (e) { return; }
        if (!next) return;
        const key = JSON.stringify(next);
        if (key === sounds.prevKey) return;
        const prev = sounds.prev;
        sounds.prev = JSON.parse(key);
        sounds.prevKey = key;
        if (sounds.live && prev && !rollingBack) {
            try { chooseSounds(prev, sounds.prev); } catch (e) { console.warn("Sound error", e); }
        }
    }

    // Call once the saved game (if any) has loaded; sounds play from then on.
    function startSounds() {
        soundForState();
        sounds.live = true;
        headTracker();
        if (config.volume > 0) {
            for (const [name, takes] of Object.entries(sounds.files)) {
                if (takes > 1) for (let i = 1; i <= takes; i++) soundAudio(name + i);
                else soundAudio(name);
            }
        }
    }

    // --- Hearing distance ---
    // Sounds fade with the local player's distance from the game: full volume within `near` metres,
    // silent from `far` metres, so people elsewhere in the world aren't disturbed. The head position
    // comes from an empty object attached to the player's head (Unity reports where it is), or from
    // pose-update until that works. All the games on a page share one tracker.
    function headTracker() {
        if (window.BanterGamesHead) return window.BanterGamesHead;
        const head = window.BanterGamesHead = { marker: null, attaching: false, markerPos: null, posePos: null };
        const scene = BS.BanterScene.GetInstance();
        scene.On('pose-update', e => {
            const h = e && e.detail && e.detail.head;
            if (h && h.position) head.posePos = h.position;
        });
        const attach = async () => {
            const uid = scene.localUser && scene.localUser.uid;
            if (!uid || head.marker || head.attaching) return;
            head.attaching = true;
            try {
                const go = await new BS.GameObject("GameSoundsHead").Async();
                head.marker = go;
                if (typeof BS.AttachedObject === 'function') {
                    const point = BS.AvatarBoneName ? BS.AvatarBoneName.HEAD : 0;
                    const attached = await go.AddComponent(new BS.AttachedObject({ uid, avatarAttachmentPoint: point }));
                    await attached.Attach(uid);
                } else if (typeof scene.LegacyAttachObject === 'function' && BS.LegacyAttachmentPosition) {
                    await scene.LegacyAttachObject(go, uid, BS.LegacyAttachmentPosition.HEAD);
                } else {
                    return; // no way to attach here: pose-update only
                }
                const PN = BS.PN || BS.PropertyName;
                if (typeof go.WatchTransform === 'function' && PN) {
                    await go.WatchTransform([PN.position], t => {
                        if (head.marker === go && t && t.position) head.markerPos = t.position;
                    });
                }
            } finally {
                head.attaching = false;
            }
        };
        const tryAttach = () => attach().catch(e => console.warn("Game sounds: could not follow the head", e));
        // The SDK drops attachments when the player leaves, so the marker is made again when they
        // come back (a moment later, so the SDK is ready).
        scene.On('user-left', e => {
            if (!(e && e.detail && e.detail.isLocal)) return;
            try { if (head.marker) head.marker.Destroy(); } catch (err) { }
            head.marker = null;
            head.markerPos = null;
        });
        scene.On('user-joined', e => {
            if (e && e.detail && e.detail.isLocal && !head.marker) setTimeout(tryAttach, 5000);
        });
        (async () => {
            while (!scene.localUser || scene.localUser.uid === undefined) await new Promise(r => setTimeout(r, 500));
            await tryAttach();
        })();
        return head;
    }

    // 0-1: how loud a sound from `centre` (a world position) is for the local player.
    function distanceGain(centre, near, far) {
        const head = headTracker();
        const p = head.markerPos || head.posePos;
        if (!p || !centre) return 1; // not known yet, so play it
        const d = Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z);
        if (d <= near) return 1;
        if (!(far > near) || d >= far) return 0;
        const f = 1 - (d - near) / (far - near);
        return f * f;
    }

    // Cells (of a 2D board) that differ between two boards.
    function boardDiff(a, b) {
        const out = [];
        for (let r = 0; r < b.length; r++) {
            for (let c = 0; c < b[r].length; c++) {
                const was = a[r] ? a[r][c] : undefined;
                if (was !== b[r][c]) out.push({ r, c, was, now: b[r][c] });
            }
        }
        return out;
    }

    function soundSnapshot() {
        const g = reversiGame;
        return { board: g.board, currentPlayer: g.currentPlayer, winner: g.winner || null, gameOver: !!g.gameOver };
    }

    function chooseSounds(prev, next) {
        const changes = boardDiff(prev.board, next.board);
        const added = changes.filter(d => !d.was && d.now);
        const flipped = changes.filter(d => d.was && d.now).length;
        const count = next.board.flat().filter(v => v).length;
        if (changes.length && count === 4 && added.length !== 1) return playSound('reset');
        if (added.length !== 1) return;
        playSound('place');
        // One tick per flipped disc, rippling outward
        const shown = Math.min(flipped, 10);
        for (let i = 0; i < shown; i++) playSound('flip', 110 + i * 65);
        let t = 110 + shown * 65 + 120;
        if (next.gameOver && !prev.gameOver) {
            playSound(next.winner === 'draw' ? 'draw' : 'win', t);
        } else if (next.currentPlayer === added[0].now) {
            playSound('pass', t); // the other side had no move, so the same player goes again
        }
    }

    // --- Turn cooldown ---
    // Stops one person from taking both sides' turns by accident (a double click, or moving again
    // before the other player has had a chance). After you move, if it is now the other side's
    // turn, you must wait `turnCooldown` seconds before you can move for them. Someone playing on
    // their own can still play both sides; they just wait. Extra turns for the same side are not
    // affected. The time is only ever compared on the mover's own clock.
    const turnGuard = { lastMove: null };

    function localUid() {
        const user = BS.BanterScene.GetInstance().localUser;
        return user && user.uid !== undefined ? String(user.uid) : null;
    }

    // True (and shows a notice) if the local user has to wait before moving for `side`.
    function turnOnCooldown(side) {
        const m = turnGuard.lastMove;
        const uid = localUid();
        if (!m || !uid || !(config.turnCooldown > 0) || m.uid !== uid || m.side === side) return false;
        const left = config.turnCooldown * 1000 - (Date.now() - m.at);
        if (left <= 0) return false;
        showTurnNotice(`Other player's turn (${Math.ceil(left / 1000)}s)`);
        return true;
    }

    // Marks outgoing state as a move by the local user for `side`.
    // `cell`: [row, col] of the disc placed (for the last-move marker).
    function stampMove(data, side, cell) {
        turnGuard.lastMove = { uid: localUid(), side, at: Date.now() };
        if (cell) turnGuard.lastMove.cell = cell;
        data.lastMove = turnGuard.lastMove;
        noteLastMove(data);
        return data;
    }

    // Call with every state loaded from the space. A reset has no lastMove, which clears it.
    function loadLastMove(data) {
        turnGuard.lastMove = (data && data.lastMove) || null;
        noteLastMove(data);
    }

    function turnStatusText() {
        const g = reversiGame;
        const names = { 1: 'Black', 2: 'White' };
        let black = 0, white = 0;
        g.board.forEach(row => row.forEach(c => { if (c === 1) black++; else if (c === 2) white++; }));
        const score = `Black ${black} - ${white} White`;
        if (g.winner === 'draw') return `Draw!  ${score}`;
        if (g.winner) return `${names[g.winner]} wins!  ${score}`;
        // The other side had no move, so the same player goes again.
        if (g.skippedTurn) return `${names[g.currentPlayer === 1 ? 2 : 1]} can't move - ${names[g.currentPlayer]} again  ${score}`;
        return `${names[g.currentPlayer]}'s turn  ${score}`;
    }

    // --- AI ---
    // Picks a move for `side` (1 = Black, 2 = White) on the 8x8 board. Returns [row, col] or null.
    //   easy: a random legal move, flipping the most discs now and then
    //   medium: looks 2 moves ahead, valuing corners and edges and avoiding the squares next to corners
    //   hard: looks as far ahead as it can in about 0.7 seconds (usually 5-7 moves), also weighing
    //         how many moves each side has; plays the last 10 squares perfectly
    const ReversiAI = (() => {
        const N = 8;
        const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
        const WEIGHTS = [
            [100, -20, 10, 5, 5, 10, -20, 100],
            [-20, -50, -2, -2, -2, -2, -50, -20],
            [10, -2, 1, 1, 1, 1, -2, 10],
            [5, -2, 1, 0, 0, 1, -2, 5],
            [5, -2, 1, 0, 0, 1, -2, 5],
            [10, -2, 1, 1, 1, 1, -2, 10],
            [-20, -50, -2, -2, -2, -2, -50, -20],
            [100, -20, 10, 5, 5, 10, -20, 100]
        ];
        const flips = (b, r, c, side) => {
            if (b[r][c] !== 0) return [];
            const other = 3 - side, out = [];
            for (const [dr, dc] of DIRS) {
                let rr = r + dr, cc = c + dc;
                const line = [];
                while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr][cc] === other) { line.push([rr, cc]); rr += dr; cc += dc; }
                if (line.length && rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr][cc] === side) out.push(...line);
            }
            return out;
        };
        const movesFor = (b, side) => {
            const out = [];
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
                if (b[r][c] !== 0) continue;
                const f = flips(b, r, c, side);
                if (f.length) out.push({ r, c, f });
            }
            return out;
        };
        const apply = (b, m, side) => { b[m.r][m.c] = side; for (const [r, c] of m.f) b[r][c] = side; };
        const undo = (b, m, side) => { b[m.r][m.c] = 0; for (const [r, c] of m.f) b[r][c] = 3 - side; };
        const count = (b, side) => { let n = 0; for (const row of b) for (const v of row) if (v === side) n++; return n; };
        const empties = b => { let n = 0; for (const row of b) for (const v of row) if (v === 0) n++; return n; };
        // The squares next to an empty corner are bad; once the corner is taken they are fine.
        const evaluate = (b, side, useMobility) => {
            const other = 3 - side;
            let score = 0;
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
                const v = b[r][c];
                if (!v) continue;
                let w = WEIGHTS[r][c];
                if (w < 0) {
                    const cr = r < 4 ? 0 : 7, cc = c < 4 ? 0 : 7;
                    if (b[cr][cc] !== 0) w = 3;
                }
                score += v === side ? w : -w;
            }
            if (useMobility) score += 5 * (movesFor(b, side).length - movesFor(b, other).length);
            return score;
        };
        let deadline = Infinity, timedOut = false, nodes = 0;
        const FINAL = 10000;
        // Negamax with alpha-beta; `exact` scores the final disc count instead of the position.
        const search = (b, side, depth, alpha, beta, passed, exact) => {
            if ((++nodes & 255) === 0 && steadyNow() > deadline) { timedOut = true; return 0; }
            const moves = movesFor(b, side);
            if (!moves.length) {
                if (passed) { const d = count(b, side) - count(b, 3 - side); return d > 0 ? FINAL + d : d < 0 ? -FINAL + d : 0; }
                return -search(b, 3 - side, depth, -beta, -alpha, true, exact);
            }
            if (depth <= 0 && !exact) return evaluate(b, side, true);
            moves.sort((x, y) => WEIGHTS[y.r][y.c] - WEIGHTS[x.r][x.c]);
            let best = -Infinity;
            for (const m of moves) {
                apply(b, m, side);
                const v = -search(b, 3 - side, depth - 1, -beta, -alpha, false, exact);
                undo(b, m, side);
                if (timedOut) return 0;
                if (v > best) best = v;
                if (v > alpha) alpha = v;
                if (alpha >= beta) break;
            }
            return best;
        };
        const rootSearch = (b, side, depth, exact) => {
            let best = -Infinity, bestMoves = [];
            for (const m of movesFor(b, side)) {
                apply(b, m, side);
                const v = -search(b, 3 - side, depth - 1, -Infinity, Infinity, false, exact);
                undo(b, m, side);
                if (timedOut) return null;
                if (v > best) { best = v; bestMoves = [m]; } else if (v === best) bestMoves.push(m);
            }
            return { best, moves: bestMoves };
        };
        const pick = list => list.length ? list[Math.floor(Math.random() * list.length)] : null;
        return {
            choose(board, side, level) {
                const b = board.map(r => [...r]);
                const moves = movesFor(b, side);
                if (!moves.length) return null;
                deadline = Infinity; timedOut = false;
                let m;
                if (level === 'easy') {
                    if (Math.random() < 0.4) {
                        const most = Math.max(...moves.map(x => x.f.length));
                        m = pick(moves.filter(x => x.f.length === most));
                    } else m = pick(moves);
                } else if (level === 'medium') {
                    m = pick(rootSearch(b, side, 2, false).moves);
                } else {
                    deadline = steadyNow() + 700;
                    // On a slow device even depth 2 can run out of time: then any legal move will do.
                    let answer = rootSearch(b, side, 2, false) || { moves };
                    if (empties(b) <= 10) {
                        const exact = rootSearch(b, side, 64, true);
                        if (exact) answer = exact;
                    } else {
                        for (let depth = 3; depth <= 12; depth++) {
                            const r = rootSearch(b, side, depth, false);
                            if (!r) break;
                            answer = r;
                        }
                    }
                    deadline = Infinity; timedOut = false;
                    m = pick(answer.moves);
                }
                return m ? [m.r, m.c] : null;
            }
        };
    })();

    // Makes and syncs the AI's move for `side`, as a click would.
    function playAI(side, level) {
        const game = reversiGame;
        if (game.gameOver || game.currentPlayer !== side || state.isSyncing) return;
        const move = ReversiAI.choose(game.board, side, level);
        if (!move) return;
        state.isSyncing = true;
        if (game.makeMove(move[0], move[1])) syncState(side, true, [move[0], move[1]]);
        else state.isSyncing = false;
    }

    function handleSquareClick(row, col) {
        const game = reversiGame;
        console.log(`Clicked: (${row}, ${col})`);
        console.log(`Current Player: ${game.currentPlayer}`);
        console.log(`Game Over: ${game.gameOver}, Is Syncing: ${state.isSyncing}`);
        
        if (game.gameOver || state.isSyncing || syncLocked()) return;
        if (game.getCaptures(row, col, game.currentPlayer).length === 0) return;
        if (turnOnCooldown(game.currentPlayer)) return; // (first: mayMove may take an idle seat, which only the move should write)
        if (!panel.mayMove(game.currentPlayer)) return;
        const side = game.currentPlayer;

        const captures = game.getCaptures(row, col, game.currentPlayer);
        console.log(`Captures length for (${row}, ${col}): ${captures.length}`);

        // Check if move is valid locally first
        if (captures.length > 0) {
            state.isSyncing = true; // Lock
            if (game.makeMove(row, col)) {
                syncState(side, false, [row, col]);
            } else {
                state.isSyncing = false; // Unlock on failed move
            }
        } else {
            console.log("Invalid Move");
        }
    }

    // Our last write, until it comes back (or 4 s pass, for one that was lost): no move is made on top of it
    // meanwhile, or its echo would put the board back to before the newer move here for a moment.
    function syncLocked() { return !!state.syncingId && steadyNow() - (state.syncingSince || 0) < 4000; }

    // `side` is the player who just moved; leave it out for a reset. `byAI` marks the AI's moves.
    function syncState(side, byAI = false, cell = null) {
        const key = `reversi_game_${config.instance}`;
        const data = reversiGame.getState();
        if (side !== undefined) stampMove(data, side, cell);
        else noteLastMove(data); // a reset: no marker
        if (byAI) data.lastMove.uid = 'ai'; // not the driver's own move, so their turn cooldown doesn't apply
        panel.stamp(data);
        state.syncingId = data.writeId; state.syncingSince = steadyNow(); // (see syncLocked)
        BS.BanterScene.GetInstance().SetPublicSpaceProps({ [key]: JSON.stringify(data) });
        // Optimistic update
        syncBoard();
    }

    // --- Last move marker ---
    // A small dot on the piece played last, so everyone can see what just changed. It is worked out by
    // comparing each new board with the one before (see soundForState), so after joining it appears
    // from the next move.
    let lastMoveCells = [];
    let lastMoveMarker = null;
    let lastMoveMaking = null;
    async function makeLastMoveMarker(dots, radius, flatten, colorHex) {
        const gen = drawGen; // (see fresh)
        const root = await new BS.GameObject("LastMoveMarker").Async();
        try {
            await root.SetParent(state.piecesRoot, false);
            await root.AddComponent(new BS.Transform());
            for (let i = 0; i < dots.length; i++) {
                const dot = await createBanterObject(root, BS.GeometryType.SphereGeometry, { radius }, colorHex,
                    new BS.Vector3(...dots[i]), false, 1.0, null, `last_move_dot_${i}`);
                dot.GetComponent(BS.ComponentType.Transform).localScale = new BS.Vector3(...flatten);
            }
        } catch (e) {
            // Remove the half-built marker (and any dots already made) before the caller retries.
            try { root.Destroy(); } catch (err) { }
            throw e;
        }
        return fresh(gen, root);
    }
    // `where` gives the marker's position, asked again after building it: the board may have moved on
    // (a reset, another move) while the marker was being made.
    async function placeLastMoveMarker(where, make) {
        const pos0 = where();
        if (!pos0) { if (lastMoveMarker) lastMoveMarker.SetActive(false); return; }
        if (!lastMoveMarker) {
            // A marker that fails to build is only a missing marker: the board update carries on, and
            // the next move tries again.
            const making = lastMoveMaking = lastMoveMaking || make();
            // (only the attempt that is still current is forgotten: one for a deleted board mustn't drop a newer one)
            try { lastMoveMarker = await making; }
            catch (e) { if (e !== STALE) console.warn("Last-move marker failed", e); if (lastMoveMaking === making) lastMoveMaking = null; return; }
            if (!lastMoveMarker) { if (lastMoveMaking === making) lastMoveMaking = null; return; }
        }
        const pos = where();
        if (!pos) { lastMoveMarker.SetActive(false); return; }
        lastMoveMarker.GetComponent(BS.ComponentType.Transform).localPosition = pos;
        lastMoveMarker.SetActive(true);
    }

    // The cell of the disc placed by the move a state was written for (saved with the move as lastMove.cell).
    // None for a reset, or a state saved without it (an older version): the marker is hidden then.
    function noteLastMove(data) {
        const cell = data && data.lastMove && data.lastMove.cell;
        const board = (data && Array.isArray(data.board) && data.board) || reversiGame.board;
        const inside = Array.isArray(cell) && cell.length === 2 && cell.every(Number.isInteger) &&
            cell[0] >= 0 && cell[0] < board.length && Array.isArray(board[cell[0]]) && cell[1] >= 0 && cell[1] < board[cell[0]].length;
        lastMoveCells = inside ? [cell] : [];
    }

    function lastMovePos() {
        const cell = lastMoveCells[0];
        if (!cell || !(reversiGame.board[cell[0]] && reversiGame.board[cell[0]][cell[1]])) return null; // kept at game over: the final disc stays marked
        const size = state.tileSize;
        return new BS.Vector3(cell[1] * size - state.offset, config.useCustomModels ? 0.2 : 0.15, cell[0] * size - state.offset);
    }

    async function syncBoard() {
        soundForState();
        // No board while the player is far away: it is drawn when it is built again.
        if (!state.shown) {
            state.isSyncing = false;
            updateTurnBoard();
            return;
        }
        if (state.syncLock) {
            state.pendingSync = true;
            return;
        }
        state.syncLock = true;
        const gen = drawGen;

        try {
            const game = reversiGame;
            const size = state.tileSize;
            const syncPromises = [];

            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    syncPromises.push((async () => {
                        if (gen !== drawGen) return; // the board was deleted meanwhile
                        const cell = game.board[r][c]; // 0, 1, or 2
                        const key = `${r}_${c}`;
                        
                        const xPos = (c * size) - state.offset;
                        const zPos = (r * size) - state.offset;
                        
                        if (cell === 0) {
                            // Hide existing
                            if (state.pieces[key]) state.pieces[key].SetActive(false);
                            const set = state.models[key];
                            if (set) { if (set[1]) set[1].SetActive(false); if (set[2]) set[2].SetActive(false); }
                            if (state.crowns[key]) state.crowns[key].SetActive(false);
                        } else {
                            // 1. Custom models: each square keeps a black and a white model (made the
                            // first time it needs them) and shows one, so a flip doesn't reload a model.
                            let piece = config.useCustomModels ? null : state.pieces[key];
                            if (config.useCustomModels) {
                                const set = state.models[key] || (state.models[key] = {});
                                if (!set[cell]) set[cell] = await createCustomPiece(state.piecesRoot, cell, new BS.Vector3(xPos, 0.1, zPos));
                                const other = set[cell === 1 ? 2 : 1];
                                if (other) other.SetActive(false);
                                piece = set[cell];
                            }

                            // 2. Create if missing (plain discs: one per square, recoloured)
                            if (!piece && !config.useCustomModels) {
                                piece = await createBanterObject(
                                    state.piecesRoot,
                                    BS.GeometryType.SphereGeometry,
                                    { radius: 0.2, height: 0.1 },
                                    COLORS.black, 
                                    new BS.Vector3(xPos, 0.11, zPos), // Resting on the square
                                    false,
                                    1.0,
                                    null,
                                    `piece_${key}`
                                );
                                const pt = piece.GetComponent(BS.ComponentType.Transform);
                                pt.localScale = new BS.Vector3(1, 0.3, 1);
                                state.pieces[key] = piece;
                            }

                            // 3. Update Appearance
                            if (piece) {
                                piece.SetActive(true);
                                if (!config.useCustomModels) {
                                     // Standard: update color
                                    const colorHex = (cell === 1) ? COLORS.black : COLORS.white;
                                    const mat = piece.GetComponent((BS.ComponentType.Material ?? BS.ComponentType.BanterMaterial));
                                    if (mat) mat.color = hexToVector4(colorHex);
                                } else {
                                     // Custom Models: Ensure type tag is set
                                     piece.currentType = cell;
                                }
                            }

                            // 2. Crown (Game Over winner highlight)
                            const showCrown = game.gameOver && game.winner && game.winner !== 'draw' && cell === game.winner;
                            if (showCrown) {
                                if (!state.crowns[key]) {
                                    // Sits on top of the disc
                                    const crownY = config.useCustomModels ? 0.22 : 0.17;
                                    state.crowns[key] = await createCrown(new BS.Vector3(xPos, crownY, zPos));
                                }
                                state.crowns[key].SetActive(true);
                            } else {
                                if (state.crowns[key]) state.crowns[key].SetActive(false);
                            }
                        }
                    })());
                }
            }
            // (a board deleted meanwhile: what was being made for it is gone, and there is nothing left to draw)
            const drawn = await Promise.allSettled(syncPromises);
            if (gen !== drawGen) return;
            const failed = drawn.find(d => d.status === 'rejected');
            if (failed) throw failed.reason;
            await placeLastMoveMarker(lastMovePos, () => makeLastMoveMarker([[0, 0, 0]], 0.07, [1, 0.35, 1], COLORS.lastMove));
            updateTurnBoard();

            // Highlight Valid Moves
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const key = `${r}_${c}`;
                    const tile = state.tiles[key];
                    if (tile) {
                        const mat = tile.GetComponent((BS.ComponentType.Material ?? BS.ComponentType.BanterMaterial));
                        if (mat) {
                            const isValid = !config.hideBoard && !game.gameOver && game.getCaptures(r, c, game.currentPlayer).length > 0;
                            mat.color = hexToVector4(isValid ? COLORS.valid : COLORS.board);
                            if (config.hideBoard) mat.color.w = 0;
                        }
                    }
                }
            }
        } finally {
            state.syncLock = false;
            if (state.pendingSync) {
                state.pendingSync = false;
                syncBoard();
            } else {
                state.isSyncing = false; // Unlock input only when fully synced and no pending calls
            }
        }
    }

    async function checkForExistingState() {
        const key = `reversi_game_${config.instance}`;
        const scene = BS.BanterScene.GetInstance();
        
        // Wait for user
        while (!scene.localUser || scene.localUser.uid === undefined) {
            await new Promise(resolve => setTimeout(resolve, 200));
        }

        const s = scene.spaceState;
        const val = (s.public && s.public[key]) || (s.protected && s.protected[key]);

        if (val) {
            try {
                const data = JSON.parse(val);
                loadLastMove(data);
                reversiGame.loadState(data);
                panel.load(data);
                syncBoard();
            } catch (e) {
                console.error("Failed to parse reversi state", e);
            }
        }
        startSounds();
    }

    function setupListeners() {
        const key = `reversi_game_${config.instance}`;
        BS.BanterScene.GetInstance().On("space-state-changed", e => {
            const changes = e.detail.changes;
            if (changes && changes.find(c => c.property === key)) {
                state.isSyncing = true; // Lock on remote change
                const s = BS.BanterScene.GetInstance().spaceState;
                const val = (s.public && s.public[key]) || (s.protected && s.protected[key]);
                if (val) {
                    try {
                        const data = JSON.parse(val);
                        loadLastMove(data);
                        reversiGame.loadState(data);
                        panel.load(data);
                        if (data && state.syncingId && (data.writeId === state.syncingId || panel.shown(state.syncingId))) state.syncingId = null; // (our last write, or one built on it)
                        syncBoard(); // This will unlock at the end
                    } catch (e) { 
                        console.error(e);
                        state.isSyncing = false; // Unlock on error
                    }
                } else {
                    state.isSyncing = false; // Unlock if no value
                }
            }
        });
    }

    function showTurnNotice(text) { if (panel) panel.notice(text); }
    function updateTurnBoard() { if (panel) panel.update(); }

    let panel = null;
    // FireRat's shared (i) info button (credits, setup guide, donate). Optional: if it doesn't
    // load within a few seconds, the panel is built without it.
    const GUIDE_URL = 'https://reversi.firer.at/';
    const GAME_INFO_SRC = 'https://firer.at/donate/game-info.js';
    let gameInfoPromise = null;
    const loadGameInfo = () => {
        gameInfoPromise = gameInfoPromise || new Promise((resolve) => {
            if (window.FireGameInfo) return resolve(window.FireGameInfo);
            const s = document.createElement('script');
            s.src = GAME_INFO_SRC;
            s.onload = () => resolve(window.FireGameInfo || null);
            s.onerror = () => { console.log('No info button: game-info.js did not load'); resolve(null); };
            setTimeout(() => resolve(window.FireGameInfo || null), 5000);
            document.head.appendChild(s);
        });
        return gameInfoPromise;
    };
    loadGameInfo();

    // --- Shared internet time ---
    // Players' clocks can be minutes apart, so times saved in the game (a turn's start, a deadline) can't be
    // compared with this device's clock directly. When the game loads it asks the internet for the time
    // (firer.at first, then public time servers) and netNow() is that time, kept running on a steady clock
    // (performance.now, which changing the device's clock doesn't move). If no source answers, netNow() is
    // this device's own clock and NET_TIME.synced stays false. A time saved in the game counts as internet
    // time only if it was saved with a matching internet-time copy beside it; anything else is timed from when this device first saw
    // it, as before. Every minute the steady clock is checked against the device's clock: if they have
    // drifted apart (the clock was changed, or the device slept), the time is asked for again, and until it
    // answers the game falls back to the device's clock. One check is shared by every FireRat game on the page.
    const NET_TIME = (() => {
        const w = typeof window !== 'undefined' ? window : {};
        if (w.__firerNetTime4) return w.__firerNetTime4;
        const mono = () => (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
        const clock = { synced: false, source: 'device', base: null, offset: 0, mono };
        const listeners = new Set();
        clock.onChange = fn => { listeners.add(fn); };
        const changed = () => { for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } } };
        w.__firerNetTime4 = clock;
        clock.now = () => clock.synced && clock.base ? clock.base.net + (mono() - clock.base.mono) : Date.now();
        // Asks one source; returns the internet time at the steady-clock moment the answer arrived (half the
        // round trip after the server read its clock).
        const ask = async (url, read) => {
            const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
            try {
                const m0 = mono();
                const res = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const server = await read(res);
                const m1 = mono();
                if (!Number.isFinite(server)) throw new Error('no time in the answer');
                return { net: server + (m1 - m0) / 2, mono: m1, wall: Date.now() };
            } finally { if (timer) clearTimeout(timer); }
        };
        const SOURCES = [
            // firer.at (GitHub Pages): its Date header, which a game can only read if the site lets other sites
            // see it (Access-Control-Expose-Headers: Date). It doesn't yet, so this is skipped quickly for now.
            ['firer.at', 'https://firer.at/', async r => { const d = r.headers.get('date'); return d ? Date.parse(d) + 500 : NaN; }], // whole seconds: +0.5 s on average
            // Public time servers that any website may ask (no key).
            ['timeapi.io', 'https://timeapi.io/api/time/current/zone?timeZone=UTC', async r => { const j = await r.json(); return Date.parse(String(j.dateTime).slice(0, 23) + 'Z'); }],
            ['utctime.app', 'https://utctime.app/api/now', async r => { const j = await r.json(); return Number(j.unix_ms); }],
            ['timezone.io', 'https://worldtime.timezone.io/api/timezone/Etc/UTC', async r => { const j = await r.json(); return Date.parse(j.utc_datetime); }],
            ['timeapi.io (again)', 'https://timeapi.io/api/time/current/zone?timeZone=UTC', async r => { const j = await r.json(); return Date.parse(String(j.dateTime).slice(0, 23) + 'Z'); }]
        ];
        const calibrate = async () => {
            if (typeof fetch !== 'function') return false;
            for (const [name, url, read] of SOURCES) {
                try {
                    const base = await ask(url, read);
                    if (Math.abs(base.net - base.wall) > 30 * 24 * 3600 * 1000) throw new Error('implausible time');
                    clock.base = base;
                    clock.offset = base.net - base.wall;
                    clock.synced = true;
                    clock.source = name;
                    console.log(`Internet time from ${name}: this device's clock is ${Math.round(-clock.offset)} ms off`);
                    return true;
                } catch (e) { console.warn(`Internet time from ${name} failed:`, e && e.message ? e.message : e); }
            }
            console.warn("No internet time: using this device's clock");
            return false;
        };
        let checking = true; // one lookup at a time, the first one included
        let failures = 0;
        const lookup = async () => {
            checking = true;
            const was = clock.synced;
            let ok = false;
            try { ok = await calibrate(); } finally { checking = false; }
            if (ok) failures = 0;
            else {
                clock.synced = false; // the old answer (if any) is dropped only now
                // Asked again after 1, 2, 4... minutes, at most every 10, by a timer of its own.
                failures++;
                setTimeout(() => { if (!checking && !clock.synced) lookup(); }, Math.min(600000, 60000 * 2 ** (failures - 1)));
            }
            if (was || clock.synced) changed();
            return ok;
        };
        clock.ready = lookup().then(ok => { if (!ok) changed(); return ok; });
        // While it has the time, every minute: has the device's clock drifted from the steady clock?
        setInterval(() => {
            if (checking || !clock.synced) return;
            const drift = Date.now() - (clock.base.wall + (mono() - clock.base.mono));
            if (Math.abs(drift) >= 2000) lookup();
        }, 60000);
        return clock;
    })();
    // This device's steady clock (ms), for timing things locally: changing the device's clock doesn't move it.
    const steadyNow = () => NET_TIME.mono();
    const netNow = () => Math.round(NET_TIME.now());

    // --- The bar under the panel, which moves it ---
    // The same code is in each of the board games, and works as the one under Fire-V-Player's playlist
    // panel. A click on the bar picks the panel up and takes it along until the next click puts it down:
    // - In VR it is held by the hand that clicked, as if on the end of its pointer.
    // - On desktop an invisible screen goes up just in front of the eyes, so the cursor is always on
    //   something that says where it is. The panel stays on the cursor's line, and the scroll wheel
    //   brings it closer or sends it further.
    // Each player moves only their own copy of the panel. It stays there until they reload the world.
    const MOVE_BAR = { width: 300, height: 40, gap: 4, idle: '#9a9aa0', hover: '#d8d8de', held: '#4CAF50' };

    // What every game in the world shares for this: where the head and hands are, the invisible screen,
    // and the one drag there can be at a time.
    function moveRig() {
        if (window.__firerMoveRig3) return window.__firerMoveRig3;
        const scene = BS.BanterScene.GetInstance();
        const PN = BS.PN || BS.PropertyName;
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const v3 = p => Array.isArray(p) ? p.slice() : [p.x, p.y, p.z];
        const q4 = q => Array.isArray(q) ? q.slice() : [q.x, q.y, q.z, q.w];
        const add = (a, b) => a.map((v, i) => v + b[i]);
        const sub = (a, b) => a.map((v, i) => v - b[i]);
        // Rotations in Unity's convention: Euler degrees applied Z, then X, then Y.
        const qMul = (a, b) => [
            a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
            a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
            a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
            a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
        ];
        const qInv = q => [-q[0], -q[1], -q[2], q[3]];
        const qRotate = (q, v) => qMul(qMul(q, [v[0], v[1], v[2], 0]), qInv(q)).slice(0, 3);
        const qEuler = e => {
            const ax = (i, deg) => { const q = [0, 0, 0, Math.cos(deg * Math.PI / 360)]; q[i] = Math.sin(deg * Math.PI / 360); return q; };
            return qMul(qMul(ax(1, e[1]), ax(0, e[0])), ax(2, e[2]));
        };
        const qToEuler = q => {
            const [x, y, z, w] = q, R = 180 / Math.PI;
            const sx = Math.max(-1, Math.min(1, 2 * (w * x - y * z)));
            if (Math.abs(sx) > 1 - 1e-9) return [Math.sign(sx) * 90, 2 * Math.atan2(y, w) * R, 0];
            return [Math.asin(sx) * R, Math.atan2(2 * (w * y + x * z), 1 - 2 * (x * x + y * y)) * R, Math.atan2(2 * (w * z + x * y), 1 - 2 * (x * x + z * z)) * R];
        };
        async function setLocal(go, pos, euler) {
            if (pos) {
                if (typeof go.SetLocalPosition === 'function') await go.SetLocalPosition(new BS.Vector3(...pos));
                else go.transform.localPosition = new BS.Vector3(...pos);
            }
            if (euler) {
                if (typeof go.SetLocalEulerAngles === 'function') await go.SetLocalEulerAngles(new BS.Vector3(...euler));
                else go.transform.localEulerAngles = new BS.Vector3(...euler);
            }
        }
        const rig = window.__firerMoveRig3 = { vr: null, drag: null, endedAt: 0, start, end, v3, qRotate, qInv, qEuler, setLocal };

        // --- Where the head and hands are, in the world ---
        // Empty objects on them, whose places Unity reports. The SDK drops attachments when the player
        // leaves, so they are made again when they come back.
        const poses = {}; // head, left, right: { pos, q }
        let markers = [], gen = 0, updateHead = null;
        const headPose = () => poses.head || updateHead;
        scene.On('pose-update', e => {
            const h = e && e.detail && e.detail.head;
            if (h && h.position && h.rotation) updateHead = { pos: v3(h.position), q: q4(h.rotation) };
        });
        function dropMarkers() {
            gen++;
            if (rig.drag) end(); // any drag, the desktop one too: its timer stops and its screen goes out of sight
            for (const go of markers) { try { go.Destroy(); } catch (e) { } }
            markers = [];
            for (const k of Object.keys(poses)) delete poses[k];
        }
        async function follow(part, attach) {
            const mine = gen;
            let go = null;
            try {
                go = await new BS.GameObject(`MoveBar_${part}`).Async();
                if (gen !== mine) { go.Destroy(); return; }
                markers.push(go);
                await attach(go);
                if (gen !== mine || typeof go.WatchTransform !== 'function' || !PN) return;
                await go.WatchTransform([PN.position, PN.rotation], t => {
                    if (gen === mine && t && t.position && t.rotation) poses[part] = { pos: v3(t.position), q: q4(t.rotation) };
                });
            } catch (e) { console.warn(`Move bar: could not follow the ${part}`, e); }
        }
        async function makeMarkers() {
            dropMarkers();
            const mine = gen;
            while (!scene.localUser || scene.localUser.uid === undefined) await wait(500);
            await wait(1000); // so the SDK is ready to attach
            if (gen !== mine) return;
            const uid = scene.localUser.uid;
            const LAP = BS.LegacyAttachmentPosition || {};
            const legacy = typeof scene.LegacyAttachObject === 'function';
            if (typeof BS.AttachedObject === 'function') {
                await follow('head', async go => {
                    const attached = await go.AddComponent(new BS.AttachedObject({ uid, avatarAttachmentPoint: BS.AvatarBoneName ? BS.AvatarBoneName.HEAD : 0 }));
                    await attached.Attach(uid);
                });
            } else if (legacy && LAP.HEAD !== undefined) await follow('head', go => scene.LegacyAttachObject(go, uid, LAP.HEAD));
            if (!rig.vr || !legacy) return;
            for (const [side, part] of [['left', LAP.LEFT_HAND !== undefined ? LAP.LEFT_HAND : 2], ['right', LAP.RIGHT_HAND !== undefined ? LAP.RIGHT_HAND : 3]]) {
                if (gen !== mine) return;
                await follow(side, go => scene.LegacyAttachObject(go, uid, part));
            }
        }
        scene.On('user-left', e => { if (e && e.detail && e.detail.isLocal) dropMarkers(); });
        scene.On('user-joined', e => { if (e && e.detail && e.detail.isLocal && !markers.length) setTimeout(() => { if (!markers.length) makeMarkers(); }, 5000); });

        // Which hand clicked: the client's trigger events say so. The holding hand's next press puts the
        // panel down, wherever it points.
        let trigger = null;
        scene.On('button-pressed', e => {
            const b = e && e.detail;
            if (!b || !BS.ButtonType || b.button !== BS.ButtonType.TRIGGER) return;
            const HS = BS.HandSide || {};
            const side = b.side === 'left' || (HS.LEFT !== undefined && b.side === HS.LEFT) ? 'left'
                : b.side === 'right' || (HS.RIGHT !== undefined && b.side === HS.RIGHT) ? 'right' : null;
            if (!side) return;
            trigger = { side, at: Date.now() };
            if (rig.drag && rig.drag.hand === side && Date.now() - rig.drag.at > 400) end();
        });
        // The hand whose trigger just went down, else the one pointing most nearly at `grab`.
        function pickHand(grab, pressed, at) {
            if (pressed && at - pressed.at < 800) return poses[pressed.side] ? pressed.side : null;
            let best = null, bestDot = -2;
            for (const side of ['left', 'right']) {
                const h = poses[side];
                if (!h) continue;
                const f = qRotate(h.q, [0, 0, 1]), v = sub(grab, h.pos);
                const dot = (f[0] * v[0] + f[1] * v[1] + f[2] * v[2]) / (Math.hypot(...v) || 1);
                if (dot > bestDot) { bestDot = dot; best = side; }
            }
            return best;
        }

        // --- Dragging ---
        // `bar`: { place, toWorld, toLocal, mover, metresPerPx, dropM, showGrip } (see addMoveBar).
        let writes = Promise.resolve(); // the drag's writes still on their way
        // The panel turns to face the player (its billboard): its turn about the vertical, seen from `head`.
        const facing = (pos, head) => {
            const x = pos[0] - head[0], z = pos[2] - head[2];
            return qEuler([0, Math.hypot(x, z) > 0.05 ? Math.atan2(x, z) * 180 / Math.PI : 0, 0]);
        };
        function start(bar, e) {
            if (rig.drag) return;
            const d = rig.drag = { bar, at: Date.now(), trigger, busy: true, from: bar.place.slice() };
            bar.showGrip();
            writes = writes.then(() => begin(d, e)).catch(err => {
                console.warn('Move bar: could not pick the panel up', err);
                if (rig.drag === d) end();
            }).then(() => { d.busy = false; });
        }
        function begin(d, e) {
            if (rig.drag !== d) return;
            const { bar } = d, head = headPose();
            if (!head) { end(); return; } // not known yet
            const centre = bar.toWorld(bar.place);
            // The point on the bar that was clicked, from the panel's middle.
            const x = e && Number(e.clientX);
            const px = e && e.clientX != null && Number.isFinite(x) ? Math.max(0, Math.min(MOVE_BAR.width, x)) : MOVE_BAR.width / 2;
            d.grabOff = [(px - MOVE_BAR.width / 2) * bar.metresPerPx, -bar.dropM, 0];
            const grab = add(centre, d.bar.offset(facing(centre, head.pos), d.grabOff));
            d.hand = rig.vr ? pickHand(grab, d.trigger, d.at) : null;
            if (d.hand) {
                const h = poses[d.hand];
                d.local = qRotate(qInv(h.q), sub(grab, h.pos));
            } else {
                const v = sub(grab, head.pos), len = Math.hypot(...v);
                d.dist = len > 1e-6 ? len : 0.3;
                d.dir = len > 1e-6 ? qRotate(qInv(head.q), v.map(c => c / len)) : [0, 0, 1];
                makeScreen().catch(err => console.warn('Move bar: could not make the drag screen', err));
            }
            d.centre = centre;
            d.timer = setInterval(() => tick(d), 33);
        }
        // Puts the panel where the hand or the cursor's line has it now. One round of writes at a time.
        function tick(d) {
            const head = headPose();
            if (rig.drag !== d || d.busy || !head) return;
            let target, plane = null;
            if (d.hand) {
                const h = poses[d.hand];
                if (!h) return;
                target = add(h.pos, qRotate(h.q, d.local));
            } else {
                target = add(head.pos, qRotate(head.q, d.dir).map(c => c * d.dist));
                // The invisible screen stays just in front of the eyes, square to them.
                if (screen) plane = { pos: add(head.pos, qRotate(head.q, [0, 0, SCREEN.depth])), q: head.q, head };
            }
            // Where the panel's middle goes so that the clicked point is at `target`, once it has turned to
            // face the player from there.
            let centre = d.centre;
            // Right above or below the head (about the grab point's distance from the panel's middle, or nearer)
            // the turn to face the player swings round, so the middle has no steady place: it keeps the last one
            // across and only follows up and down.
            const across = Math.hypot(target[0] - head.pos[0], target[2] - head.pos[2]);
            const off = d.bar.offset(facing(d.centre, head.pos), d.grabOff);
            if (across <= Math.hypot(off[0], off[2]) + 0.1) centre = [d.centre[0], target[1] - off[1], d.centre[2]];
            else for (let i = 0; i < 6; i++) centre = sub(target, d.bar.offset(facing(centre, head.pos), d.grabOff));
            const jobs = [];
            if (d.failed || Math.hypot(...sub(centre, d.centre)) >= 0.002) {
                const local = d.bar.toLocal(centre);
                jobs.push(setLocal(d.bar.mover, local).then(() => {
                    d.failed = false;
                    d.centre = centre;
                    if (!d.cancelled) d.bar.place.splice(0, 3, ...local);
                }, () => { d.failed = true; }));
            }
            // The screen's place is used for the cursor only once Unity has taken it.
            if (plane) jobs.push(setLocal(screen, plane.pos, qToEuler(plane.q)).then(() => { d.plane = plane; }, () => { d.plane = null; }));
            if (!jobs.length) return;
            d.busy = true;
            writes = Promise.all(jobs).then(() => { d.busy = false; });
        }
        // Puts the panel down; with `cancel`, back where it was picked up (for when it is next built).
        function end(cancel) {
            const d = rig.drag;
            if (!d) return;
            rig.drag = null;
            rig.endedAt = Date.now();
            clearInterval(d.timer);
            d.bar.showGrip();
            if (cancel) {
                d.cancelled = true;
                d.bar.place.splice(0, 3, ...d.from);
            }
            // The screen goes out of sight after the writes still on their way, unless another drag has it.
            writes = writes.then(async () => {
                const gone = screen;
                if (!gone || (rig.drag && !rig.drag.hand)) return;
                try { await setLocal(gone, [0, -1000, 0]); } catch (e) {
                    // It can't be left in front of the eyes, catching clicks: the next drag makes a new one.
                    screen = null;
                    try { gone.Destroy(); } catch (err) { }
                }
            });
        }

        // --- The invisible screen for desktop ---
        // `px` pixels and `width` metres wide, `depth` metres from the eyes: the cursor can't leave it.
        const SCREEN = { px: 512, width: 3, depth: 0.3 };
        let screen = null, making = false;
        async function makeScreen() {
            if (screen || making) return;
            making = true;
            let go = null;
            try {
                const k = SCREEN.width / (SCREEN.px / 100); // a UI is 100 pixels per metre at scale 1
                go = await new BS.GameObject({ name: 'MoveBar_Screen', localPosition: new BS.Vector3(0, -1000, 0), localScale: new BS.Vector3(k, k, k) }).Async();
                const UI = BS.BanterUI || BS.UI;
                const ui = await go.AddComponent(new UI(new BS.Vector2(SCREEN.px, SCREEN.px), false));
                if (typeof ui.SetBackgroundColor === 'function') ui.SetBackgroundColor(new BS.Vector4(0, 0, 0, 0));
                const el = ui.CreateVisualElement();
                await el.Async();
                // All but invisible: still something for the pointer to land on.
                el.SetStyles({ width: '100%', height: '100%', backgroundColor: 'rgba(0, 0, 0, 0.01)' });
                const m = SCREEN.width / SCREEN.px;
                el.OnMouseMove(e => {
                    const d = rig.drag, p = d && d.plane;
                    const x = e ? Number(e.clientX) : NaN, y = e ? Number(e.clientY) : NaN;
                    if (!p || d.hand || !Number.isFinite(x) || !Number.isFinite(y)) return;
                    // The cursor's place in the world, then as a line from the eyes.
                    const at = add(p.pos, qRotate(p.q, [(x - SCREEN.px / 2) * m, -(y - SCREEN.px / 2) * m, 0]));
                    const v = sub(at, p.head.pos), len = Math.hypot(...v);
                    if (len > 1e-6) d.dir = qRotate(qInv(p.head.q), v.map(c => c / len));
                });
                // The next click, wherever the cursor is, puts the panel down.
                el.OnMouseDown(e => {
                    if (e && e.button) return;
                    if (rig.drag && !rig.drag.hand && Date.now() - rig.drag.at > 300) end();
                });
                if (typeof el.OnWheel === 'function') el.OnWheel(e => {
                    const d = rig.drag, dy = e ? Number(e.deltaY) : 0;
                    if (d && !d.hand && dy) d.dist = Math.max(0.4, Math.min(15, d.dist * Math.pow(1.1, -Math.sign(dy))));
                });
                screen = go;
            } catch (err) {
                if (go) { try { go.Destroy(); } catch (e) { } }
                throw err;
            } finally { making = false; }
        }

        (async () => {
            // A standalone headset is always in VR; anything else is asked.
            if (/Quest|OculusBrowser|Pico/i.test(navigator.userAgent || '')) rig.vr = true;
            else if (typeof scene.IsVR !== 'function') rig.vr = true; // an older client: follows the hands if it has them
            else rig.vr = (await Promise.race([scene.IsVR(), wait(3000)]).catch(() => true)) !== false;
            makeMarkers().catch(e => console.warn('Move bar: could not follow the player', e));
            if (!rig.vr) await makeScreen(); // now, so the first drag follows the cursor straight away
        })().catch(e => console.warn('Move bar: could not set up', e));
        return rig;
    }

    // Puts the bar under a panel.
    //   mover: the object that holds the panel and turns to face the player. The bar goes in it beside the
    //          panel, as a UI inside another UI's object doesn't show.
    //   place: [x, y, z], where the mover is in the board's root. Kept up to date as the panel is moved.
    //   scale: the mover's scale, [x, y, z];  panelHeight: the panel's height in pixels
    async function addMoveBar({ title, mover, place, scale, panelHeight }) {
        const rig = moveRig();
        const boardPos = rig.v3(config.boardPosition), boardQ = rig.qEuler(rig.v3(config.boardRotation));
        const boardScale = rig.v3(config.boardScale).map(n => n || 1);
        const drop = (panelHeight + MOVE_BAR.height) / 200 + MOVE_BAR.gap / 100; // a UI is 100 pixels per metre at scale 1
        let obj = null, rootEl = null, grip = null;
        try {
            obj = await new BS.GameObject({
                name: title + '_MoveBar',
                parent: mover,
                localPosition: new BS.Vector3(0, -drop, 0),
                localEulerAngles: new BS.Vector3(0, 0, 0),
                localScale: new BS.Vector3(1, 1, 1)
            }).Async();
            const ui = await obj.AddComponent(new BS.BanterUI(new BS.Vector2(MOVE_BAR.width, MOVE_BAR.height), false));
            if (typeof ui.SetBackgroundColor === 'function') ui.SetBackgroundColor(new BS.Vector4(0, 0, 0, 0));
            rootEl = ui.CreateVisualElement();
            await rootEl.Async();
            const clear = { backgroundColor: 'rgba(0, 0, 0, 0)' };
            // A grey pill. The bar around it is clear, but still there to point at, so it's easy to hit.
            rootEl.SetStyles({ ...clear, display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' });
            if (rootEl.parent && rootEl.parent.SetStyles) rootEl.parent.SetStyles(clear);
            grip = ui.CreateVisualElement(rootEl);
            await grip.Async();
            grip.SetStyles({ width: '230px', height: '14px', borderRadius: '7px', backgroundColor: MOVE_BAR.idle });
        } catch (err) {
            // What was made of it goes (its elements first, as for the panel), so a failed bar leaves nothing behind.
            for (const x of [grip, rootEl, obj]) { if (x) { try { x.Destroy(); } catch (e) { } } }
            throw err;
        }
        let hover = false;
        const bar = {
            mover, place,
            // In the panel's own metres (its scale only): offset() then turns them and applies the board's scale,
            // in that order, as Unity shows the panel (it turns before the board's scale is applied).
            metresPerPx: Math.abs(scale[0]) / 100,
            dropM: drop * Math.abs(scale[1]),
            offset: (q, u) => rig.qRotate(boardQ, rig.qRotate(rig.qInv(boardQ), rig.qRotate(q, u)).map((v, i) => v * boardScale[i])),
            toWorld: p => rig.qRotate(boardQ, p.map((v, i) => v * boardScale[i])).map((v, i) => v + boardPos[i]),
            toLocal: p => rig.qRotate(rig.qInv(boardQ), p.map((v, i) => v - boardPos[i])).map((v, i) => v / boardScale[i]),
            // Green while the panel is held, lighter under the pointer, else grey.
            showGrip: () => {
                const held = rig.drag && rig.drag.bar === bar;
                try { grip.SetStyles({ backgroundColor: held ? MOVE_BAR.held : hover ? MOVE_BAR.hover : MOVE_BAR.idle }); } catch (e) { }
            },
            // Before the panel is deleted. A panel still held then goes back to where it was picked up.
            remove: () => {
                if (rig.drag && rig.drag.bar === bar) rig.end(true);
                try { rootEl.Destroy(); } catch (e) { console.warn(title + ': could not delete the move bar', e); }
            }
        };
        if (typeof rootEl.OnMouseDown === 'function') {
            rootEl.OnMouseDown(e => {
                if (e && e.button) return; // the main button / trigger only
                if (Date.now() - rig.endedAt < 400) return; // the click that just put it down
                if (rig.drag) rig.end();
                else rig.start(bar, e);
            });
            rootEl.OnMouseEnter(() => { hover = true; bar.showGrip(); });
            rootEl.OnMouseLeave(() => { hover = false; bar.showGrip(); });
        }
        return bar;
    }

    // --- Game panel: turn, seats, Reset and Mute, seat locking, and switching off when far away ---
    // The same code is in each of the two-player board games (it started in Chess). It uses the
    // game's own `config`, `sounds`, `MUTE_KEY`, `headTracker` and `localUid`.
    //
    // Seats: each side can be claimed by one player, and then only they can move for it. A seat can
    // be taken over when its player has left the space, or has left their turn untouched for
    // `lockTimeout` seconds. Unclaimed sides can be moved by anyone. While a game is under way only
    // its seated players (or the space host) can reset it, unless a seat is empty or idle.
    //
    // Far away: beyond `cullDistance` metres the board and the panel are deleted, and built again on
    // return, so a game nobody is near costs next to nothing. They are never shrunk to nothing instead:
    // the SDK drops a panel whose scale is 0. Moves made meanwhile still arrive, and the players' seats,
    // the AI and the sounds don't need the board.
    //
    // opts: {
    //   title, key (space state key), centre (world Vector3),
    //   sides: [{ id, label, bg, fg }]   id = the side value the game uses for turns,
    //   turn(): side id whose turn it is, or null when the game is over,
    //   status(): text for the header,
    //   resetFreely(): true when anyone may reset (nothing played yet, or the game is over),
    //   reset(): resets the game (and syncs it),
    //   getState(): the game's current state object, used when only the seats change,
    //   buttons: [{ text, color, onClick }]   extra buttons beside Reset,
    //   position: [x, y, z] default panel position relative to the root,
    //   scale: default panel scale (multiplied by config.scoreboardScale),
    //   ai: { levels: ['easy', ...], play(side, level) }   optional computer player (see below)
    // }
    //
    // AI: with `ai` set, the panel gets a VS AI button that puts a computer player in a free seat and
    // then cycles its level (the last level turns it off). The AI's seat is { uid: 'ai', ai: level }
    // in the synced seats, so everyone sees it. Exactly one client plays for it: the human seated
    // opposite, or the lowest uid in the space when nobody is seated. That client calls
    // ai.play(side, level) on the AI's turn, which makes and syncs a move like a click would. Anyone
    // can click the AI's seat to take it over.
    function createGamePanel(opts) {
        const scene = BS.BanterScene.GetInstance();
        const P = { seats: {}, lastActionTime: 0, seenAt: 0, data: null, ui: null, building: null, rootEl: null, culled: true, place: null, bar: null, notice: '', noticeTimer: null, sent: [], obs: { data: null, seats: {}, key: null, seenAt: 0 }, localMoves: [], lostKinds: [], nextKind: null, edited: null, seq: 0, meta: new Map(), lostIds: [], noticeIds: new Map(), lostLineage: [], noticeLineage: new Map(), lostChanges: [], noticeChanges: new Map(), lostInfo: [], noticeInfo: new Map(), lateResets: new Map(), receipts: new Map(), keySeen: new Map(), obsCount: 0, lastShown: new Set(), releaseLater: new Set() };
        const v3 = a => Array.isArray(a) ? new BS.Vector3(...a) : a;

        const me = () => {
            // Names can hold formatting tags (<color=...>): show the plain name
            const cleanName = n => String(n === undefined || n === null ? '' : n).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() || 'Player';
            const u = scene.localUser;
            return u && u.uid !== undefined ? { uid: String(u.uid), name: cleanName(u.name) } : null;
        };
        const AI_UID = 'ai';
        const isAI = side => !!(P.seats[side] && P.seats[side].ai);
        const present = uid => !!uid && (String(uid) === AI_UID || (scene.localUser && String(scene.localUser.uid) === String(uid)) || !!(scene.users && scene.users[uid]));
        // Idle: it is that side's turn and nothing has happened for lockTimeout seconds. Timed by the internet
        // time (netNow) from when the state was saved, when it was saved as internet time (netTime, a copy of
        // lastActionTime, matches it) and this device has that time too;
        // otherwise on this device's clock from when the state arrived here, because players' clocks can be
        // minutes apart and lastActionTime comes from whoever wrote it.
        const idleAge = () => {
            const d = P.obs.data;
            if (NET_TIME.synced && d && d.lastActionTime > 0 && d.netTime === d.lastActionTime) return Math.max(0, netNow() - d.lastActionTime);
            return steadyNow() - P.obs.seenAt;
        };
        // Not while a board write of ours is on its way: the turn shown then is our local one, not one
        // anyone has seen, so its idle time hasn't started.
        const idle = side => {
            if (!(config.lockTimeout > 0) || isAI(side) || opts.turn() !== side || !P.obs.key || boardPending()) return false;
            return idleAge() > config.lockTimeout * 1000;
        };
        const free = side => { const s = P.seats[side]; return !s || !present(s.uid) || idle(side); };
        const isHost = () => {
            const m = me();
            if (!m) return false;
            if (scene.space && scene.space.owner && String(scene.space.owner.uid) === m.uid) return true;
            const uids = Object.keys(scene.users || {}).map(String).sort();
            return uids.length > 0 && uids[0] === m.uid;
        };

        // --- State ---
        // Observed: the last state read from the space (P.obs). Pending: our own writes still on their way
        // (P.sent). They are kept apart: idle times and the AI's turns come only from observed states, and
        // when a write is lost the observed seats and board are what we go back to.
        //
        // A pending write is confirmed when an observed state shows its effect:
        //  - a seat or VS AI change: the state has the same seat on every side that write changed (whoever
        //    wrote the state, and whatever happened to the other seats);
        //  - a move or reset: the state is that write, or a later write of ours that contains it. A write
        //    contains the pending write it was built on (a seat change made while a move is on its way is
        //    built on that move), and in games that change their board before writing (opts.optimistic) a
        //    move contains our earlier moves since the board was last loaded.
        const isBoardKind = kind => kind === 'move' || kind === 'aimove' || kind === 'reset' || kind === 'dead';
        const sameSeat = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
        // The same occupant (the same person, or an AI), whatever their settings (e.g. the AI's level).
        const sameOccupant = (a, b) => !!a && !!b && (a.ai ? !!b.ai : (!b.ai && String(a.uid) === String(b.uid)));
        // The sides whose seat in `seats` differs from the observed seats, with their new seat.
        // `edited`: sides the write itself set, kept as changes even where they match the observed seat (a
        // release of a seat whose claim is still on its way must be seen as that seat empty).
        function seatChanges(seats, edited) {
            const changes = {};
            for (const s of opts.sides) if (!sameSeat((seats || {})[s.id], P.obs.seats[s.id]) || (edited && edited.includes(s.id))) changes[s.id] = (seats || {})[s.id] || null;
            return changes;
        }
        const keeps = (changes, seats) => Object.keys(changes).every(k => sameSeat(changes[k], (seats || {})[k]));
        // Every write of ours is kept in P.meta (by id) while any write of ours is pending, also after its own
        // 5 s timer has run out, so a write built on it still knows what it carries.
        //  kinds: the effects it carries that no observed state has shown yet, by write id (its own and those
        //         of the pending writes it was built on); a loss reports only these.
        //  resets: the resets among them, by write id (with their order), until one is seen.
        // True if the write carries a board change of ours that hasn't been seen.
        function carriesBoard(w) { return [...w.kinds.values()].some(isBoardKind); }
        function boardPending() { return P.sent.some(carriesBoard); }
        // A game state without what changes on every write (ids, times, seats): the position itself.
        // (marked dead stones in any order are the same marking)
        const boardSig = d => JSON.stringify(d || null, (k, v) => ['writeId', 'lastActionTime', 'netTime', 'seats', 'lastModified', 'at'].includes(k) ? undefined : (k === 'dead' && Array.isArray(v) ? [...v].sort() : v));
        function blankState() { try { return opts.blank ? opts.blank() : null; } catch (e) { return null; } }
        // Adds the seats to an outgoing game state. Call for every state the game writes.
        function stamp(data, kind = 'move') {
            if (P.nextKind) { kind = P.nextKind; P.nextKind = null; }
            if (kind === 'move' && ((data.lastMove && data.lastMove.uid === 'ai') || (data.moveBy && data.moveBy.uid === 'ai'))) kind = 'aimove';
            const builtOn = data.writeId;
            const beforeSig = P.dataSig; // the position this write was made from (for its sig), as it was then
            data.seats = { ...P.seats };
            data.lastActionTime = netNow();
            data.netTime = NET_TIME.synced ? data.lastActionTime : null; // equal to lastActionTime when that is internet time (see idleAge)
            const writeId = Math.random().toString(36).slice(2, 10);
            data.writeId = writeId;
            P.data = data;
            P.dataSig = boardSig(data); // now: the game may change this board in place with its next move
            const contains = new Set();
            const base = builtOn ? P.meta.get(builtOn) : null;
            if (base) { contains.add(base.id); for (const id of base.contains) contains.add(id); }
            if (isBoardKind(kind) && kind !== 'reset' && opts.optimistic) for (const id of P.localMoves) contains.add(id);
            if (kind === 'reset') P.localMoves = []; // a reset replaces the board: earlier local moves aren't part of it
            const entry = { id: writeId, kind, contains, changes: seatChanges(data.seats, P.edited), seq: ++P.seq, data, obsKey: P.obs.key, obsIdx: P.obsCount };
            P.edited = null;
            entry.kinds = new Map([[writeId, kind]]);
            entry.resets = new Map(kind === 'reset' ? [[writeId, entry.seq]] : []);
            // Seats taken from a player who is still here (allowed only because they were idle), with the seat they
            // replace: shown as ours only until a new state from someone else still has that player there (see load).
            entry.idleClaims = {};
            for (const k of Object.keys(entry.changes)) {
                const old = P.obs.seats[k], now = entry.changes[k];
                if (old && !old.ai && present(old.uid) && now && String(now.uid) !== String(old.uid)) entry.idleClaims[k] = old;
            }
            for (const id of contains) {
                const c = P.meta.get(id);
                if (!c) continue;
                for (const [k, v] of c.kinds) entry.kinds.set(k, v);
                for (const [r, s] of c.resets) entry.resets.set(r, s);
            }
            // Same move from the same position (e.g. PASS pressed again while the first is on its way): the echo
            // of either settles both. Not resets: two resets from one position are still two resets.
            // With nothing saved yet, the position is the opening one (opts.blank), as it is once a save of it arrives.
            // Where the board changes before the write goes out (opts.optimistic), the position is the one shown
            // when the move was made (e.g. the start of a Checkers jump), else the saved one.
            if (isBoardKind(kind) && kind !== 'reset') {
                entry.from = (opts.optimistic ? beforeSig : P.obs.sig) || boardSig(blankState()); // the position it was made from
                entry.sig = `${kind}|${entry.from}|${boardSig(data)}`;
            }
            entry.timer = setTimeout(() => lost(entry), 5000);
            P.meta.set(writeId, entry);
            P.sent.push(entry);
            if (isBoardKind(kind)) P.localMoves.push(writeId);
            return data;
        }
        const LOST = {
            move: "Your move didn't go through: someone else wrote at the same moment. Make it again",
            moved: "Your move didn't go through: someone else wrote at the same moment, and the game has changed since",
            aimove: "The AI's move didn't go through. It will move again",
            reset: "The reset didn't go through. Press Reset again",
            dead: "Marking those stones didn't go through. Click them again",
            seats: "Your seat change didn't go through. Try again",
            ai: "The VS AI change didn't go through. Press VS AI again"
        };
        // The notice lines for lost writes ([id, kind] pairs, their P.noticeInfo-style info). "Make it again" only
        // if the game is (back) where a lost move was made from: else the position has changed (someone else's
        // move), and that move may not even be possible now.
        function lostTexts(ids, info, here = P.obs.sig) {
            const at = here || boardSig(blankState());
            ids = [...ids];
            info = new Map(info);
            const replay = ids.some(([x, k]) => k === 'move' && (!info.get(x) || !info.get(x).from || info.get(x).from === at));
            return [...new Set(ids.map(([, k]) => k))].map(k => (k === 'move' && !replay ? LOST.moved : LOST[k]) || LOST.move);
        }
        // A lost seat change whose every side a newer seat change of ours, still on its way, changes again is not
        // reported: it goes with those writes instead (reported with them if they are lost too, settled with them).
        function handOn(id, kind, seq, ch) {
            const sides = Object.keys(ch || {});
            const newer = P.sent.filter(w => (w.seq || 0) > (seq || 0) && sides.some(s => s in w.changes));
            if (!sides.length || !sides.every(s => newer.some(w => s in w.changes))) return false;
            for (const w of newer) w.kinds.set(id, kind);
            return true;
        }
        // The same for a loss waiting to be shown (by what P.lostInfo kept of it).
        function handOnLost(id, kind) {
            if (isBoardKind(kind)) return false;
            const i = (P.lostInfo.find(([x]) => x === id) || [])[1] || {};
            return handOn(id, kind, i.seq, i.changes);
        }
        function dropLost(keep) {
            P.lostIds = P.lostIds.filter(([x]) => keep(x));
            P.lostKinds = [...new Set(P.lostIds.map(([, k]) => k))];
            P.lostChanges = P.lostChanges.filter(([x]) => P.lostIds.some(([y]) => y === x));
            P.lostInfo = P.lostInfo.filter(([x]) => P.lostIds.some(([y]) => y === x));
        }
        // A write that never showed up in the space within 5 seconds.
        function lost(entry) {
            const k = P.sent.indexOf(entry);
            if (k < 0) return;
            P.sent.splice(k, 1);
            // A newer write of ours that contains this one decides for both: it takes on what this one still carries
            // (also effects handed to this one after the newer write was made), to settle or report.
            const heirs = P.sent.filter(w => w.contains.has(entry.id));
            if (heirs.length) {
                for (const w of heirs) for (const [k, v] of entry.kinds) w.kinds.set(k, v);
                P.lostLineage.push([entry.id, [...entry.kinds.keys()]]); // so a late echo of this one still takes back its part
                return;
            }
            // A seat change that a pending write of ours also carries (a move made from that seat): that write
            // now carries it too, so it is settled with it, or reported with it if that write is lost. Each seat
            // change this write still carries is handed on by itself; only what no pending write carries is reported.
            const report = [];
            for (const [id, kind] of entry.kinds) {
                const e = P.meta.get(id);
                const ch = e ? e.changes : {};
                const sides = Object.keys(ch);
                if (!isBoardKind(kind) && sides.length) {
                    // (by the seats it actually sent: a side it didn't change still went out as it was)
                    const carrier = P.sent.find(w => sides.every(s => sameSeat(((w.data && w.data.seats) || {})[s], ch[s])));
                    if (carrier) { carrier.kinds.set(id, kind); continue; }
                    if (handOn(id, kind, e ? e.seq : 0, ch)) continue;
                }
                report.push([id, kind]);
            }
            // Of two lost seat changes, one changing again every side the other changed, only the newer is reported.
            const chOf = x => (P.meta.get(x) || {}).changes || {};
            const seqOf = x => (P.meta.get(x) || {}).seq || 0;
            const obsolete = ([id, kind]) => !isBoardKind(kind) && Object.keys(chOf(id)).length && Object.keys(chOf(id))
                .every(s => report.some(([y, k]) => y !== id && !isBoardKind(k) && seqOf(y) > seqOf(id) && s in chOf(y)));
            report.splice(0, report.length, ...report.filter(r => !obsolete(r)));
            if (!report.length && entry.kinds.size) return; // all handed on
            for (const [id, kind] of report) {
                if (!P.lostKinds.includes(kind)) P.lostKinds.push(kind);
                P.lostIds.push([id, kind]);
                const e = P.meta.get(id);
                if (!isBoardKind(kind) && e && Object.keys(e.changes).length) P.lostChanges.push([id, { ...e.changes }]); // see load
                // Its order (a late reset retires the moves before it) and, for a move, what it was (a retry of the
                // same move that gets through takes this back).
                P.lostInfo.push([id, { seq: e ? e.seq : 0, sig: e && e.sig ? e.sig : null, from: e && e.from ? e.from : null, changes: e ? { ...e.changes } : {} }]);
            }
            // A lost reset that still shows up later says "Game reset" then, even after this notice has gone: once,
            // whichever write carrying it comes back first (one record for all of them).
            const resetIds = report.filter(([, k]) => k === 'reset').map(([x]) => x);
            if (resetIds.length) {
                const rec = { until: steadyNow() + 30000 };
                for (const x of [...resetIds, entry.id]) P.lateResets.set(x, rec);
                // (and every write of ours in between that carried it on, e.g. B in A -> B -> this one)
                for (const e of P.meta.values()) if (resetIds.some(r => e.resets.has(r) || e.contains.has(r))) P.lateResets.set(e.id, rec);
            }
            // What a lost move was (its sig), kept for 30 s apart from the notice: if it shows up late, an equal retry
            // of it still on its way is settled by it (see load).
            const moveSigs = report.map(([x]) => P.meta.get(x)).filter(e => e && e.sig).map(e => e.sig);
            if (moveSigs.length) {
                const rec = { sigs: moveSigs, until: steadyNow() + 30000 };
                for (const x of new Set([...report.map(([x]) => x), entry.id])) P.receipts.set(x, rec);
            }
            P.lostLineage.push([entry.id, report.map(([x]) => x)]); // what a late echo of this write would show
            if (!P.sent.length) { restoreObserved(); retryReleases(); }
            else if (!opts.optimistic || !boardPending()) showLost();
            // else: the board still shows a move of ours on its way; say so once it is back to a saved state
        }
        // Goes back to the last observed state: its seats, its board (opts.onLost), and our write base.
        function restoreObserved() {
            P.seats = { ...P.obs.seats };
            P.data = P.obs.data;
            P.dataSig = P.obs.sig;
            P.localMoves = [];
            P.meta.clear();
            update();
            if (opts.onLost) opts.onLost();
            if (opts.onSeats) opts.onSeats();
            showLost();
        }
        // One notice for everything lost close together. It remembers the writes it is about, so it is taken
        // back if one of them shows up after all (see load).
        // A loss notice still up is added to, so a late echo of an earlier write still takes back only its part.
        function showLost() {
            // (a seat change replaced meanwhile by a newer one of ours, still on its way, isn't shown: see handOn)
            if (P.lostIds.some(([x, k]) => handOnLost(x, k))) { const gone = new Set(P.lostIds.filter(([x]) => P.sent.some(w => w.kinds.has(x))).map(([x]) => x)); dropLost(x => !gone.has(x)); }
            if (!P.lostKinds.length) return;
            const ids = new Map([...P.noticeIds, ...P.lostIds]);
            const lineage = new Map([...P.noticeLineage, ...P.lostLineage]);
            const changes = new Map([...P.noticeChanges, ...P.lostChanges]);
            const info = new Map([...P.noticeInfo, ...P.lostInfo]);
            notice(lostTexts(ids, info).join(' / '));
            P.noticeIds = ids;
            P.noticeLineage = lineage;
            P.noticeChanges = changes;
            P.noticeInfo = info;
            P.lostInfo = [];
            P.lostKinds = [];
            P.lostIds = [];
            P.lostLineage = [];
            P.lostChanges = [];
        }
        // Call with every game state loaded from the space (after the game has loaded it).
        function load(data) {
            const id = data && data.writeId;
            const seats = (data && data.seats) || {};
            // The writes of ours this state is built from: the write itself and those it contains (also known
            // after their timers have run out). Its board shows their effects.
            const known = id ? P.meta.get(id) : null;
            const shown = new Set(known ? [id, ...known.contains] : []);
            // A state seen here before a write of ours was made (seen again, e.g. a late copy) can't confirm that
            // write's seat change by having the same seats: it is older than the change.
            const seenIdx = id && P.keySeen.has(id) ? P.keySeen.get(id) : null;
            const newerThan = w => seenIdx === null || seenIdx > (w.obsIdx || 0);
            // Equivalent attempts (same move from the same position) count as shown too, for their board change;
            // a seat they also changed only once this state has that seat.
            const sigs = new Set([...shown].map(x => P.meta.get(x)).filter(e => e && e.sig).map(e => e.sig));
            // Also of a move we said was lost (no longer tracked) that shows up after all: a retry of it settles too.
            if (id) for (const x of [id, ...(P.noticeLineage.get(id) || [])]) { const i = P.noticeInfo.get(x); if (i && i.sig) sigs.add(i.sig); }
            // (also after that notice has gone: see P.receipts; a seat change is still only settled by its seat)
            const nowR = steadyNow();
            for (const [x, rec] of P.receipts) if (rec.until < nowR) P.receipts.delete(x);
            if (id && P.receipts.has(id)) for (const g of P.receipts.get(id).sigs) sigs.add(g);
            // Writes whose board change this state shows, though a seat change of theirs is still on its way.
            const boardAck = new Set();
            // Also attempts whose own timers have run out but which a pending write still carries. The board change
            // is settled in every write that carries it; a seat change still needs a state that has that seat.
            for (const w of P.meta.values()) {
                if (!w.sig || !sigs.has(w.sig) || shown.has(w.id)) continue;
                if (keeps(w.changes, seats)) { shown.add(w.id); continue; }
                boardAck.add(w.id);
                w.kind = 'seats'; w.sig = null; // only its seat change is still on its way
                for (const e of P.meta.values()) if (e.kinds.has(w.id)) e.kinds.set(w.id, 'seats');
            }
            // Resets this state shows: only a write of ours in its lineage confirms one, never a seat match.
            const confirmed = new Map();
            for (const x of shown) { const e = P.meta.get(x); if (e) for (const [r, s] of e.resets) confirmed.set(r, s); }
            const resetSeq = Math.max(0, ...confirmed.values());
            // Our board writes made before a confirmed reset were on the replaced board: retired, without a notice,
            // also those whose own timers have run out but which a pending write still carries.
            // A seat change such a write made counts only if this state has that seat: else it stays on its way.
            for (const e of P.meta.values()) {
                if (!isBoardKind(e.kind) || e.seq >= resetSeq || shown.has(e.id)) continue;
                if (!Object.keys(e.changes).length || keeps(e.changes, seats)) { shown.add(e.id); continue; }
                boardAck.add(e.id);
                e.kind = 'seats'; e.sig = null;
                for (const c of P.meta.values()) if (c.kinds.has(e.id)) c.kinds.set(e.id, 'seats');
            }
            const done = new Set(P.sent.filter(w => shown.has(w.id)).map(w => w.id));
            // Seat changes this state shows. A seat match settles only the seat change: a write that also carries
            // a move or a reset of ours not yet seen stays pending for that.
            // (only the sides this state has as they set them: an older change since overwritten settles nothing)
            const settled = [...shown].map(x => P.meta.get(x)).filter(Boolean)
                .map(e => ({ seq: e.seq, changes: Object.fromEntries(Object.entries(e.changes).filter(([k, v]) => sameSeat(v, seats[k]))) }));
            for (const w of P.sent) {
                if (done.has(w.id) || isBoardKind(w.kind) || !keeps(w.changes, seats) || !newerThan(w)) continue;
                settled.push({ seq: w.seq, changes: { ...w.changes } });
                shown.add(w.id);
                w.changes = {};
            }
            // A seat change whose own timer has run out, carried on by another write: settled once this state has it.
            for (const e of P.meta.values()) if (!isBoardKind(e.kind) && !P.sent.includes(e) && Object.keys(e.changes).length && keeps(e.changes, seats) && newerThan(e)) shown.add(e.id);
            // A newer seat change seen replaces our older pending changes of the same side, so they aren't replayed.
            for (const w of P.sent) {
                if (done.has(w.id)) continue;
                const had = Object.keys(w.changes).length;
                for (const c of settled) if (c.seq > w.seq) for (const k of Object.keys(c.changes)) delete w.changes[k];
                if (!isBoardKind(w.kind) && had && !Object.keys(w.changes).length) shown.add(w.id);
            }
            // (also those whose own timers have run out, carried on by another write: see handOn)
            for (const e of P.meta.values()) if (!isBoardKind(e.kind) && !P.sent.includes(e) && Object.keys(e.changes).length && Object.keys(e.changes).every(k => settled.some(c => c.seq > e.seq && k in c.changes))) shown.add(e.id);
            // Drop what is now settled from every write that carries it.
            for (const e of P.meta.values()) {
                for (const x of shown) e.kinds.delete(x);
                for (const [r, s] of e.resets) if (confirmed.has(r) || s < resetSeq) e.resets.delete(r); // earlier resets are replaced too
            }
            for (const w of P.sent) if (!done.has(w.id) && !isBoardKind(w.kind) && !w.kinds.size && !w.resets.size) done.add(w.id);
            for (const w of P.sent) if (done.has(w.id)) clearTimeout(w.timer);
            P.sent = P.sent.filter(w => !done.has(w.id));
            if (!P.sent.length) P.meta.clear();
            // A write we said was lost has shown up after all: take that notice back.
            // A write we said was lost has shown up after all: take back what it carried; the rest of the notice stays.
            // A lost seat or VS AI change that this state has anyway (whoever wrote it) is taken back too.
            const seatBack = [...P.noticeChanges].filter(([, ch]) => keeps(ch, seats)).map(([x]) => x);
            // A lost move made again from the same position, which this state shows: that notice is taken back too.
            // (only once this state also has the seat it took, if it took one)
            const sigBack = [...P.noticeInfo].filter(([x, i]) => i.sig && sigs.has(i.sig) && P.noticeIds.has(x) && keeps(i.changes || {}, seats)).map(([x]) => x);
            // A lost seat or VS AI change that a newer one of ours for the same seat has replaced (seen, or still on
            // its way): trying it again would undo the newer one, so its notice goes.
            const newerSeq = (s, k) => settled.some(c => c.seq > s && k in c.changes) || P.sent.some(w => w.seq > s && k in w.changes);
            const newer = (x, k) => newerSeq((P.noticeInfo.get(x) || {}).seq || 0, k);
            const supBack = [...P.noticeChanges].filter(([x, ch]) => Object.keys(ch).length && Object.keys(ch).every(k => newer(x, k))).map(([x]) => x);
            let lateReset = false;
            if ((id && (P.noticeIds.has(id) || P.noticeLineage.has(id))) || seatBack.length || sigBack.length || supBack.length) {
                const back = new Set(id && (P.noticeIds.has(id) || P.noticeLineage.has(id)) ? [id, ...(P.noticeLineage.get(id) || []), ...(known ? known.contains : [])] : []);
                for (const x of [...seatBack, ...sigBack, ...supBack]) back.add(x);
                const resets = [...back].filter(x => P.noticeIds.get(x) === 'reset');
                const wasReset = resets.length > 0;
                // A late reset replaced the board our earlier lost moves were made on: their notices go too.
                const resetSeq = Math.max(0, ...resets.map(x => (P.noticeInfo.get(x) || {}).seq || 0));
                // (older lost resets too: the newer one replaced them)
                for (const [x, k] of P.noticeIds) if (isBoardKind(k) && ((P.noticeInfo.get(x) || {}).seq || Infinity) < resetSeq) back.add(x);
                for (const x of resets) { const rec = P.lateResets.get(x); if (rec) for (const [y, r] of P.lateResets) if (r === rec) P.lateResets.delete(y); }
                lateReset = wasReset;
                const left = [...P.noticeIds].filter(([x]) => !back.has(x));
                const lineage = [...P.noticeLineage].filter(([x]) => !back.has(x));
                const changes = [...P.noticeChanges].filter(([x]) => !back.has(x));
                const info = [...P.noticeInfo].filter(([x]) => !back.has(x));
                // (a reset we said was lost changes the board when it shows up, on every board)
                const text = [wasReset ? "Game reset" : '', ...lostTexts(left, info, data ? boardSig(data) : null)].filter(Boolean).join(' / ');
                if (text) notice(text); else P.notice = '';
                // (after notice(), which starts a new notice with none of these)
                P.noticeIds = new Map(left);
                P.noticeLineage = new Map(lineage);
                P.noticeChanges = new Map(changes);
                P.noticeInfo = new Map(info);
            }
            // A reset of ours reported lost whose notice has gone, showing up now: say so once.
            const now = steadyNow();
            for (const [x, rec] of P.lateResets) if (rec.until < now || rec.used) P.lateResets.delete(x);
            if (id && P.lateResets.has(id)) {
                const rec = P.lateResets.get(id);
                rec.used = true; // every write carrying it: done
                for (const [x, r] of P.lateResets) if (r === rec) P.lateResets.delete(x);
                if (!lateReset && !confirmed.size) { noticeAlso("Game reset"); if (opts.onSeats) opts.onSeats(); }
            }
            P.lastShown = new Set([...shown, ...boardAck]); // (api.shown: the board change is settled)
            const t = (data && data.lastActionTime) || 0;
            // A different write starts a new idle period, even with the same lastActionTime; the same write
            // seen again (an echo, or a reload after a lost write) doesn't.
            const key = id || t;
            const fresh = key !== P.obs.key;
            if (id && !P.keySeen.has(id)) {
                P.keySeen.set(id, ++P.obsCount);
                if (P.keySeen.size > 100) P.keySeen.delete(P.keySeen.keys().next().value);
            }
            const before = P.obs.seats;
            P.obs = { data: data || null, seats: { ...seats }, key, seenAt: key !== P.obs.key ? steadyNow() : P.obs.seenAt, sig: data ? boardSig(data) : null };
            P.data = data || null;
            P.dataSig = P.obs.sig;
            P.localMoves = []; // the game's board is this state's now
            // Seats: the observed ones, with our seat changes still on their way on top. A side someone else has
            // just changed (a state not written by us shows a different seat there than before) is theirs: our
            // pending change for that side isn't used.
            P.seats = { ...P.obs.seats };
            // The change stays pending (a state that shows it confirms it, else it is reported lost); it just isn't used.
            // The same goes for a seat we took because its player was idle, once a new state from someone else
            // still has that player there: they have acted since, so they aren't idle.
            for (const w of P.sent) for (const k of Object.keys(w.changes)) {
                if (!w.hidden) w.hidden = new Set();
                if (!known && !sameSeat(P.obs.seats[k], before[k]) && !sameSeat(P.obs.seats[k], w.changes[k])) w.hidden.add(k);
                if (!known && fresh && w.idleClaims && w.idleClaims[k] && sameSeat(P.obs.seats[k], w.idleClaims[k])) w.hidden.add(k);
                // Someone else in that seat here, other than the idle player our claim replaces (also in a state of
                // ours): they are shown, so the seat isn't taken for ours (clicking it acts on them, not on us).
                if (w.changes[k] && P.obs.seats[k] && !sameSeat(P.obs.seats[k], w.changes[k]) && !(known && w.idleClaims && w.idleClaims[k] && sameSeat(P.obs.seats[k], w.idleClaims[k])) &&
                    // (an older echo of ours, with the setting we had sent then, isn't someone else: our newer one shows)
                    !(known && (w.seq || 0) > (known.seq || 0) && sameSeat(P.obs.seats[k], ((known.data && known.data.seats) || {})[k]) && sameOccupant(P.obs.seats[k], w.changes[k]))) w.hidden.add(k);
                // An AI can't sit opposite an AI: such a change (built on an older seat map) isn't used.
                if (w.changes[k] && w.changes[k].ai && opts.sides.some(o => String(o.id) !== String(k) && P.seats[o.id] && P.seats[o.id].ai)) w.hidden.add(k);
                if (!w.hidden.has(k)) P.seats[k] = w.changes[k];
            }
            P.lastActionTime = t;
            // Losses still waiting to be reported that this state shows after all are dropped.
            if (P.lostIds.length) {
                // Those a newer seat change of ours still on its way replaces go with it (see handOn).
                if (P.lostIds.some(([x, k]) => handOnLost(x, k))) { const gone = new Set(P.lostIds.filter(([x]) => P.sent.some(w => w.kinds.has(x))).map(([x]) => x)); dropLost(x => !gone.has(x)); }
                // (also those a newer seat change of ours for the same seat has replaced, as for the notice)
                const lostSeq = new Map(P.lostInfo.map(([x, i]) => [x, i.seq || 0]));
                const replaced = new Set(P.lostChanges.filter(([x, ch]) => Object.keys(ch).length && Object.keys(ch).every(k => newerSeq(lostSeq.get(x) || 0, k))).map(([x]) => x));
                P.lostIds = P.lostIds.filter(([x]) => !shown.has(x) && !replaced.has(x));
                P.lostKinds = [...new Set(P.lostIds.map(([, k]) => k))];
                P.lostLineage = P.lostLineage.filter(([x]) => !shown.has(x));
                P.lostChanges = P.lostChanges.filter(([x]) => P.lostIds.some(([y]) => y === x));
                P.lostInfo = P.lostInfo.filter(([x]) => P.lostIds.some(([y]) => y === x));
            }
            if (!boardPending()) showLost();
            if (confirmed.size && !opts.optimistic) { noticeAlso("Game reset"); if (opts.onSeats) opts.onSeats(); }
            update();
            checkAI();
            retryReleases();
        }
        // True while the saved game can't be played here (opts.readOnly, e.g. it has another board size): only
        // Reset may write, so a seat change doesn't save this board over it.
        function readOnly(say) {
            if (!(opts.readOnly && opts.readOnly())) return false;
            if (say) notice("The saved game has another board size. Press Reset to start a new game here");
            return true;
        }
        // Writes a seat change. Returns false if it wasn't written (the board is read-only).
        function writeSeats(seats, kind = 'seats', quiet = false) {
            if (readOnly(!quiet)) return false;
            // Built on our newest pending board write (a move or a reset, so it isn't undone and this write carries
            // it), if it was made on the board still shown; otherwise on the observed state (another state has loaded
            // since, and that board is the one in use).
            const carrier = [...P.sent].reverse().find(w => w.resets.size || carriesBoard(w));
            // A move or reset of ours on its way that this write can't carry (another state has loaded since it was
            // made, or a reset is older than the newest move): wait, so the board isn't written back over it.
            const resetOut = P.sent.some(w => w.resets.size);
            if ((carrier && carrier.obsKey !== P.obs.key) || (resetOut && !carrier.resets.size)) {
                if (!quiet) notice(resetOut ? "Your reset is still on its way. Try again in a moment" : "Your move is still on its way. Try again in a moment");
                return false;
            }
            P.edited = opts.sides.filter(s => !sameSeat(seats[s.id], P.seats[s.id])).map(s => s.id);
            P.seats = seats;
            const base = (carrier && carrier.obsKey === P.obs.key ? carrier.data : P.obs.data) || opts.getState();
            const data = stamp({ ...base, seats }, kind);
            scene.SetPublicSpaceProps({ [opts.key]: JSON.stringify(data) });
            update();
            if (opts.onSeats) opts.onSeats();
            return true;
        }
        // Milliseconds until `side`'s seat counts as idle (Infinity if it never will as things stand).
        function idleIn(side) {
            const seat = P.seats[side];
            if (!seat || seat.ai || !(config.lockTimeout > 0) || opts.turn() !== side || !P.obs.key || !present(seat.uid) || boardPending()) return Infinity;
            return Math.max(0, config.lockTimeout * 1000 - idleAge());
        }

        // --- Rules ---
        // True if the local player may move for `side`. Takes over an abandoned seat; otherwise
        // shows a notice and returns false when someone else holds it.
        // True if the local player could move for `side` now (their seat, a free seat or no seat),
        // without taking the seat or showing a notice.
        // True while our reset is on its way on a board that only clears when it comes back: a move now
        // would be made on the old game.
        function resetPending() {
            return !opts.optimistic && P.sent.some(w => w.resets.size); // a seat write built on the reset carries it too
        }
        // True while an AI move of ours is on its way (also carried by a later write): nobody moves on the board
        // it was made on until it is seen or lost.
        function aiMovePending() { return P.sent.some(w => [...w.kinds.values()].includes('aimove')); }
        function couldMove(side) {
            if (readOnly(false)) return false;
            if (resetPending() || aiMovePending()) return false;
            const seat = P.seats[side];
            if (!seat) return true;
            if (seat.ai) return false;
            const m = me();
            return !!m && (String(seat.uid) === m.uid || free(side));
        }

        // With takeSeat false it only says no (with its notice): it never takes a seat, and a free one counts as yes.
        function mayMove(side, takeSeat = true) {
            if (readOnly(true)) return false;
            if (resetPending()) { notice("Resetting..."); return false; }
            if (aiMovePending()) { notice("The AI's move is on its way"); return false; }
            const seat = P.seats[side];
            if (!seat) return true;
            if (seat.ai) {
                notice("The AI is thinking...");
                return false;
            }
            const m = me();
            if (m && String(seat.uid) === m.uid) return true;
            if (m && free(side)) {
                if (!takeSeat) return true;
                const label = (opts.sides.find(s => s.id === side) || {}).label || side;
                notice(`${label} was ${present(seat.uid) ? 'idle' : 'empty'} - seat taken`);
                const seats = { ...P.seats, [side]: { uid: m.uid, name: m.name } };
                for (const s of opts.sides) if (s.id !== side && seats[s.id] && String(seats[s.id].uid) === m.uid) seats[s.id] = null;
                // Both sides it changed are the move's seat changes (as writeSeats marks them), so a seat it frees counts as
                // freed even where it matches the saved seats: an older claim of ours still on its way can't show us there too.
                P.edited = [...new Set([...(P.edited || []), ...opts.sides.filter(s => !sameSeat(seats[s.id], P.seats[s.id])).map(s => s.id)])];
                P.seats = seats; // the move that follows writes them
                return true;
            }
            notice(`It is ${seat.name}'s turn`);
            return false;
        }
        function mayReset() {
            if (opts.resetFreely()) return true;
            const claimed = opts.sides.filter(s => P.seats[s.id] && !P.seats[s.id].ai);
            if (claimed.length === 0) return true;
            const m = me();
            if (m && claimed.some(s => String(P.seats[s.id].uid) === m.uid)) return true;
            if (isHost()) return true;
            if (opts.sides.some(s => P.seats[s.id] && free(s.id))) return true;
            notice("Only the seated players can reset a game in progress");
            return false;
        }
        function clickSeat(side) {
            const m = me();
            if (!m) return notice("Could not find your user id");
            const seat = P.seats[side];
            const label = (opts.sides.find(s => s.id === side) || {}).label || side;
            if (seat && String(seat.uid) === m.uid) {
                if (writeSeats({ ...P.seats, [side]: null })) notice(`You left ${label}`);
            } else if (!seat || seat.ai || free(side)) {
                const seats = { ...P.seats, [side]: { uid: m.uid, name: m.name } };
                for (const s of opts.sides) if (s.id !== side && seats[s.id] && String(seats[s.id].uid) === m.uid) seats[s.id] = null;
                if (writeSeats(seats)) notice(seat && seat.ai ? `You replaced the AI on ${label}` : `You took ${label}`);
            } else {
                notice(`${label} is taken by ${seat.name}`);
            }
        }
        function clickReset() {
            // One reset at a time: a double press sends one (also on boards that reset before the write comes back).
            if (resetPending() || (P.sent.length && P.sent[P.sent.length - 1].kind === 'reset')) return notice(opts.optimistic ? "Game reset" : "Resetting...");
            if (!mayReset()) return;
            P.nextKind = 'reset';
            opts.reset();
            P.nextKind = null;
            // Boards that change only when the write comes back say so once it has (see load).
            notice(opts.optimistic ? "Game reset" : "Resetting...");
        }

        // --- AI player ---
        const aiName = level => `AI (${level.charAt(0).toUpperCase()}${level.slice(1)})`;
        const aiSeat = level => ({ uid: AI_UID, name: aiName(level), ai: level });
        // The one client that plays for the AI: the first human seated, else the lowest uid here.
        function aiDriver() {
            const human = opts.sides.map(s => P.seats[s.id]).find(s => s && !s.ai && present(s.uid));
            if (human) return String(human.uid);
            const uids = Object.keys(scene.users || {}).map(String);
            const m = me();
            if (m && !uids.includes(m.uid)) uids.push(m.uid);
            return uids.sort()[0] || null;
        }
        // VS AI: adds an AI to a free seat (the one the clicker isn't in), then steps through the
        // levels, then removes it. In a game under way only its seated players (or the host) may, or anyone when no person is seated.
        function clickAI() {
            if (!opts.ai) return;
            const levels = opts.ai.levels;
            const m = me();
            if (!m) return notice("Could not find your user id");
            const humans = opts.sides.filter(s => P.seats[s.id] && !P.seats[s.id].ai && present(P.seats[s.id].uid));
            if (!opts.resetFreely() && humans.length > 0 && !humans.some(s => String(P.seats[s.id].uid) === m.uid) && !isHost()) {
                return notice("Only the seated players can change the AI");
            }
            const aiSide = opts.sides.find(s => isAI(s.id));
            if (aiSide) {
                const next = levels[levels.indexOf(P.seats[aiSide.id].ai) + 1];
                if (writeSeats({ ...P.seats, [aiSide.id]: next ? aiSeat(next) : null }, 'ai')) notice(next ? `AI is now ${next}` : "AI removed");
                return;
            }
            const mine = opts.sides.find(s => P.seats[s.id] && String(P.seats[s.id].uid) === m.uid);
            const open = opts.sides.filter(s => s !== mine && (!P.seats[s.id] || free(s.id)));
            // Seated: the AI takes the other side. Not seated: it takes the last side, so you can go first.
            const side = mine ? open[0] : open[open.length - 1];
            if (!side) return notice("No free seat for the AI");
            if (writeSeats({ ...P.seats, [side.id]: aiSeat(levels[0]) }, 'ai')) notice(`${aiName(levels[0])} took ${side.label}`);
        }
        // On the AI's turn the driver waits a moment (so the move is visible), then plays it, unless
        // something changed meanwhile. Rechecked on every state and every 2 seconds.
        const AI = { timer: null, pending: null, at: 0 };
        function checkAI() {
            if (!opts.ai) return;
            const side = opts.turn();
            const seat = side !== null && side !== undefined ? P.obs.seats[side] : null; // the seat the space shows, not one of ours on its way
            const m = me();
            if (!seat || !seat.ai || !m || aiDriver() !== m.uid || P.sent.length || readOnly(false)) { // a write of ours on its way: wait until it is seen
                clearTimeout(AI.timer);
                AI.timer = null;
                AI.pending = null;
                return;
            }
            const tag = `${P.obs.key}:${side}:${seat.ai}`;
            // Already moving for this state; try again if our move never came back.
            if (AI.pending === tag && Date.now() - AI.at < 8000) return;
            clearTimeout(AI.timer);
            AI.pending = tag;
            AI.at = Date.now();
            AI.timer = setTimeout(() => {
                AI.timer = null;
                const now = P.obs.seats[side];
                if (opts.turn() !== side || !now || !now.ai || `${P.obs.key}:${side}:${now.ai}` !== tag) return;
                const driver = me();
                if (!driver || aiDriver() !== driver.uid || P.sent.length || readOnly(false)) return; // someone else drives the AI now, or a write is on its way
                try { opts.ai.play(side, now.ai); } catch (e) { console.error(opts.title + ": AI move failed", e); }
            }, 700 + Math.random() * 600);
        }

        // --- Panel ---
        // Shows `text` together with the loss notices still up, which stay tracked (a late echo still takes back
        // its own part).
        function noticeAlso(text) {
            const kept = [P.noticeIds, P.noticeLineage, P.noticeChanges, P.noticeInfo];
            notice([text, ...lostTexts(P.noticeIds, P.noticeInfo)].join(' / '));
            [P.noticeIds, P.noticeLineage, P.noticeChanges, P.noticeInfo] = kept;
        }
        function notice(text) {
            P.noticeIds = new Map(); // a new notice isn't about earlier lost writes
            P.noticeLineage = new Map();
            P.noticeChanges = new Map();
            P.noticeInfo = new Map();
            P.notice = text;
            clearTimeout(P.noticeTimer);
            // Once it has gone, a late write coming back doesn't bring it back up.
            P.noticeTimer = setTimeout(() => { P.notice = ''; P.noticeIds = new Map(); P.noticeLineage = new Map(); P.noticeChanges = new Map(); P.noticeInfo = new Map(); update(); }, 3000);
            update();
        }
        function seatText(side) {
            const seat = P.seats[side.id];
            const m = me();
            if (!seat) return `${side.label}: [CLAIM]`;
            if (m && String(seat.uid) === m.uid) return `${side.label}: YOU [LEAVE]`;
            if (seat.ai) return `${side.label}: ${seat.name} [TAKE]`;
            if (!present(seat.uid)) return `${side.label}: Left [TAKE]`;
            if (idle(side.id)) return `${side.label}: ${seat.name} (idle) [TAKE]`;
            return `${side.label}: ${seat.name}`;
        }
        function update() {
            const ui = P.ui;
            if (!ui || P.culled) return;
            try {
                ui.status.text = opts.status();
                ui.notice.text = P.notice;
                if (ui.mute) ui.mute.text = sounds.muted ? "UNMUTE" : "MUTE";
                if (ui.ai) {
                    const aiSide = opts.sides.find(s => isAI(s.id));
                    ui.ai.text = aiSide ? `AI: ${P.seats[aiSide.id].ai.toUpperCase()}` : "VS AI";
                }
                const turn = opts.turn();
                const m = me();
                for (const side of opts.sides) {
                    const btn = ui.seatBtns[side.id];
                    const seat = P.seats[side.id];
                    btn.text = seatText(side);
                    let border = '#666666';
                    if (seat && !present(seat.uid)) border = '#e57373';
                    else if (seat && idle(side.id)) border = '#ffb300';
                    else if (turn === side.id) border = '#4CAF50';
                    else if (seat && m && String(seat.uid) === m.uid) border = '#2e7d32';
                    btn.SetStyles({ borderColor: border, borderWidth: turn === side.id ? '4px' : '2px' });
                }
            } catch (e) { }
        }

        async function build() {
            if (config.hideUI || P.ui || P.building) return;
            P.building = (async () => {
                const pos = config.scoreboardPosition && !config.scoreboardPosition.every(n => n === 0) ? config.scoreboardPosition : opts.position;
                const mul = config.scoreboardScale || [1, 1, 1];
                const base = opts.scale || 0.24;
                // Where the panel is: its own place, or wherever this player has moved it (see addMoveBar).
                if (!P.place) P.place = Array.isArray(pos) ? pos.slice(0, 3) : [pos.x, pos.y, pos.z];
                // The mover holds the panel and the bar under it, and turns to face the player.
                const mover = await new BS.GameObject({
                    name: opts.title + "_PanelMover",
                    parent: opts.root(),
                    localPosition: v3(P.place),
                    localEulerAngles: v3(config.scoreboardRotation || [0, 0, 0]),
                    localScale: new BS.Vector3(base * mul[0], base * mul[1], base * mul[2])
                }).Async();
                const obj = await new BS.GameObject({
                    name: opts.title + "_Panel",
                    parent: mover,
                    localPosition: new BS.Vector3(0, 0, 0),
                    localEulerAngles: new BS.Vector3(0, 0, 0),
                    localScale: new BS.Vector3(1, 1, 1)
                }).Async();
                const bb = await mover.AddComponent(new BS.BanterBillboard({ smoothing: 1, enableXAxis: false, enableYAxis: true }));
                bb.enableXAxis = false;
                const panel = await obj.AddComponent(new BS.BanterUI(new BS.Vector2(650, 270), false));
                const clear = { backgroundColor: 'rgba(0,0,0,0)' };
                const rootEl = P.rootEl = panel.CreateVisualElement();
                await rootEl.Async();
                rootEl.SetStyles({
                    backgroundColor: 'rgba(15, 18, 26, 0.94)', display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'space-between',
                    paddingTop: '14px', paddingBottom: '14px', paddingLeft: '18px', paddingRight: '18px',
                    borderRadius: '16px', borderWidth: '3px', borderColor: 'rgba(80, 95, 125, 0.85)',
                    width: '100%', height: '100%'
                });
                if (rootEl.parent && rootEl.parent.SetStyles) rootEl.parent.SetStyles(clear);
                const row = async (extra) => {
                    const r = panel.CreateVisualElement(rootEl);
                    await r.Async();
                    r.SetStyles({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', ...clear, ...extra });
                    return r;
                };
                const label = async (parent, text, styles) => {
                    const l = panel.CreateLabel(undefined, parent);
                    await l.Async();
                    l.text = text;
                    l.SetStyles({ ...clear, ...styles });
                    return l;
                };
                const button = async (parent, text, styles, onClick) => {
                    const b = panel.CreateButton(parent);
                    await b.Async();
                    if (b.parent && b.parent.SetStyles) b.parent.SetStyles({ ...clear, backgroundImage: 'none' });
                    b.text = text;
                    b.SetStyles({ color: 'white', fontWeight: 'bold', borderRadius: '8px', borderWidth: '0px', backgroundImage: 'none', ...styles });
                    b.OnClick(() => { try { onClick(); } catch (e) { console.error(opts.title + ": button error", e); } });
                    return b;
                };

                const header = await row({ marginBottom: '4px' });
                await label(header, opts.title.toUpperCase(), { color: '#f0f0f0', fontSize: '26px', fontWeight: 'bold', marginRight: '10px' });
                const status = await label(header, '', { color: '#ffcc00', fontSize: '24px', fontWeight: 'bold', textAlign: 'center', flexGrow: '1' });
                // The (i) button at the end of the header.
                const gameInfo = await loadGameInfo();
                if (gameInfo) {
                    try {
                        const b = config.boardScale;
                        const rootScale = Math.abs(Array.isArray(b) ? b[0] : (b && b.x)) || 1;
                        await gameInfo.attach({
                            panel, root: rootEl, header, anchor: obj,
                            anchorScale: base * mul[0] * rootScale,
                            mount: { parent: opts.root(), position: P.place, parentScale: rootScale },
                            game: opts.title, guideUrl: GUIDE_URL
                        });
                    } catch (e) { console.log(opts.title + ': could not add the info button: ' + (e && e.message || e)); }
                }

                const seatsRow = await row({ marginTop: '6px', marginBottom: '6px' });
                const seatBtns = {};
                for (const side of opts.sides) {
                    seatBtns[side.id] = await button(seatsRow, '', {
                        backgroundColor: side.bg, color: side.fg, fontSize: '20px',
                        paddingTop: '10px', paddingBottom: '10px', paddingLeft: '10px', paddingRight: '10px',
                        borderWidth: '2px', borderColor: '#666666', flexGrow: '1', flexBasis: '0', marginLeft: '6px', marginRight: '6px'
                    }, () => clickSeat(side.id));
                }

                const actions = await row({});
                const small = { fontSize: '18px', paddingTop: '8px', paddingBottom: '8px', paddingLeft: '18px', paddingRight: '18px', marginRight: '10px' };
                await button(actions, "RESET", { backgroundColor: '#c62828', ...small }, clickReset);
                for (const extra of (opts.buttons || [])) await button(actions, extra.text, { backgroundColor: extra.color || '#1565c0', ...small }, extra.onClick);
                const aiBtn = opts.ai ? await button(actions, "VS AI", { backgroundColor: '#6a1b9a', ...small }, clickAI) : null;
                const mute = await button(actions, sounds.muted ? "UNMUTE" : "MUTE", { backgroundColor: '#37474f', ...small }, () => {
                    sounds.muted = !sounds.muted;
                    try { localStorage.setItem(MUTE_KEY, sounds.muted ? '1' : '0'); } catch (e) { }
                    update();
                });
                const noticeLabel = await label(actions, '', { color: '#ff7043', fontSize: '16px', textAlign: 'right', flexGrow: '1' });

                P.ui = { obj, status, seatBtns, mute, ai: aiBtn, notice: noticeLabel };
                update();
                // The panel works without its bar, so a bar that fails is tried again on its own (a few times, while
                // this panel is still up) rather than failing the panel.
                const addBar = async tries => {
                    try {
                        const bar = await addMoveBar({ title: opts.title, mover, place: P.place, scale: mul.map(n => base * n), panelHeight: 270 });
                        if (!P.ui || P.ui.obj !== obj) { bar.remove(); return; } // the panel was deleted meanwhile
                        P.bar = bar;
                    } catch (e) {
                        console.warn(opts.title + ": could not add the bar that moves the panel", e);
                        if (tries > 1) setTimeout(() => { if (P.ui && P.ui.obj === obj && !P.bar) addBar(tries - 1); }, 10000);
                    }
                };
                await addBar(3);
            })().catch(e => console.warn(opts.title + ": could not build the panel", e)).finally(() => {
                P.building = null;
            });
            return P.building;
        }

        // Deletes an object and everything in it. The SDK's page takes only the object itself off its list and
        // keeps all its children, so without this the list would grow with every rebuild.
        function destroyTree(obj) {
            try {
                const inside = new Map(); // each object's children
                for (const o of Object.values(obj.scene.objects)) {
                    const id = String(o.parent);
                    if (inside.has(id)) inside.get(id).push(o);
                    else inside.set(id, [o]);
                }
                const forget = parent => {
                    const id = String(parent.unityId);
                    const children = parent.unityId ? inside.get(id) : null;
                    if (!children) return;
                    inside.delete(id);
                    for (const o of children) {
                        forget(o);
                        o.Destroy(true); // off the page's list only: Unity deletes it along with obj
                    }
                };
                forget(obj);
            } catch (e) { console.warn("Could not clear a deleted object's children", e); }
            obj.Destroy();
        }

        // --- Deleting the board when far away ---
        // Builds the board and the panel, and draws the game as it is now.
        async function showGame() {
            try {
                await opts.buildBoard();
                state.shown = true;
                P.culled = false;
                await opts.redraw();
                await build();
                // (a panel that failed to build counts as a failed build: deleted and tried again)
                if (!config.hideUI && !P.ui) throw new Error("the panel wasn't built");
            } catch (e) {
                retryAt = steadyNow() + 10000;
                await deleteGame(); // whatever was built of it
                throw e;
            }
            update();
        }
        // Deletes them. Nothing is drawn any more from the moment `state.shown` is false; what is already
        // being drawn or built finishes first, so no piece is left behind without its board.
        async function deleteGame() {
            state.shown = false;
            P.culled = true;
            await Promise.race([Promise.allSettled([P.building, opts.drawn()]), new Promise(r => setTimeout(r, 8000))]);
            const rootEl = P.rootEl;
            if (P.bar) P.bar.remove();
            P.ui = P.rootEl = P.bar = null;
            // The panel's elements go before its object: deleting only the object leaves them all in the
            // page's list of elements, which would grow with every rebuild.
            if (rootEl) {
                try { rootEl.Destroy(); } catch (e) { console.warn(opts.title + ": could not delete the panel", e); }
                await new Promise(r => setTimeout(r, 60));
            }
            const root = opts.root();
            opts.clearBoard();
            if (root) destroyTree(root);
        }
        function distance() {
            const head = headTracker();
            const p = head.markerPos || head.posePos;
            const c = opts.centre;
            return p && c ? Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) : null; // null: not known yet
        }
        let changing = false; // one change at a time: a player may turn round while the board is being built
        let retryAt = 0;
        async function checkDistance() {
            const d = distance();
            if (changing || d === null || steadyNow() < retryAt) return;
            // Deleted past cullDistance, built again a metre inside it, so it doesn't flicker at the edge.
            const off = P.culled ? d > config.cullDistance - 1 : d > config.cullDistance;
            if (off === P.culled) return;
            changing = true;
            try { await (off ? deleteGame() : showGame()); }
            catch (e) { console.warn(opts.title + ": could not build or delete the board", e); }
            finally { changing = false; }
        }
        // Shows the game for the first time, unless the player is far from it. Their position can take a
        // moment to arrive; if it doesn't, the game is shown anyway.
        async function start() {
            if (config.cullDistance > 0) {
                for (let i = 0; i < 20 && distance() === null; i++) await new Promise(r => setTimeout(r, 250));
                setInterval(checkDistance, 1000);
                if (distance() > config.cullDistance) return;
            }
            changing = true;
            try { await showGame(); }
            catch (e) {
                console.error(opts.title + ": could not build the board", e);
                if (!(config.cullDistance > 0)) setTimeout(() => showGame().catch(err => console.error(opts.title + ": could not build the board", err)), 10000);
            } finally { changing = false; }
        }

        // --- Start ---
        setInterval(update, 10000); // so idle and departed players show up
        if (opts.ai) setInterval(checkAI, 2000); // a driver who left is replaced; a lost AI move is retried
        scene.On("user-joined", () => update());
        // Frees the seats of a player who leaves. Only one player still here (the lowest uid) writes it.
        // If a write of ours that this can't be built on is still on its way, it is tried again once that settles
        // (P.releaseLater), as long as the player is still away and still holds the seat.
        // Returns false if it still has to be written.
        function releaseSeatsOf(left, again = false) {
            const m = me();
            if (!m || m.uid === left || (again && present(left))) return true;
            const held = opts.sides.filter(s => P.seats[s.id] && String(P.seats[s.id].uid) === left);
            if (held.length === 0) return true;
            const others = Object.keys(scene.users || {}).map(String).filter(x => x !== left);
            if (!others.includes(m.uid)) others.push(m.uid);
            if (others.sort()[0] !== m.uid) return true;
            const seats = { ...P.seats };
            for (const s of held) seats[s.id] = null;
            return writeSeats(seats, 'seats', true);
        }
        function retryReleases() {
            for (const uid of [...P.releaseLater]) if (releaseSeatsOf(uid, true)) P.releaseLater.delete(uid);
        }
        scene.On("user-left", e => {
            const u = e && e.detail;
            const left = u && (u.uid ?? (u.user && u.user.uid));
            if (!left) return;
            // (only when whoever left had a seat here: a departure that changes nothing on this board writes nothing)
            const hadSeat = opts.sides.some(side => { const s = P.seats[side.id]; return s && !s.ai && String(s.uid) === String(left); });
            if (!hadSeat) { update(); return; }
            if (!releaseSeatsOf(String(left))) P.releaseLater.add(String(left));
            // Also any other seat whose player is gone (a release that whoever left before couldn't finish):
            // every client tries these, so they don't wait on one that has left.
            for (const side of opts.sides) {
                const seat = P.seats[side.id];
                if (seat && !seat.ai && String(seat.uid) !== String(left) && !present(seat.uid) && !releaseSeatsOf(String(seat.uid), true)) P.releaseLater.add(String(seat.uid));
            }
            update();
        });

        // Once the internet time is known (or known to be missing), idle seats are worked out with it: show that.
        // Also whenever it is lost or found again later.
        const onClock = () => { update(); if (opts.onClock) opts.onClock(); };
        NET_TIME.ready.then(onClock);
        NET_TIME.onChange(onClock);
        const api = { start, stamp, load, idleIn, mayMove, couldMove, busy: () => resetPending() || readOnly(false), obsKey: () => P.obs.key, shown: id => P.lastShown.has(id), notice, update, clickSeat, clickReset, clickAI };
        // For debugging from the browser console: window.__gamePanels[key].debug()
        (window.__gamePanels = window.__gamePanels || {})[opts.key] = {
            ...api,
            debug: () => ({ culled: P.culled, seats: P.seats, aiDriver: opts.ai ? aiDriver() : null, lastActionTime: P.lastActionTime, turn: opts.turn(),
                ui: P.ui && { status: P.ui.status.text, notice: P.ui.notice.text, seats: Object.fromEntries(Object.entries(P.ui.seatBtns).map(([k, b]) => [k, b.text])) } })
        };
        return api;
    }

    // --- Main Initializer ---
    let initialized = false;
    const initGame = async () => {
        if (initialized) return;
        initialized = true;
        console.log("Reversi: Initializing Game...");

        // Initialize game logic
        if (!reversiGame) {
            reversiGame = new ReversiGame();
        }

        // Convert config arrays to BS.Vector3 now that BS is available
        config.boardPosition = new BS.Vector3(...config.boardPosition);
        config.boardRotation = new BS.Vector3(...config.boardRotation);
        config.boardScale = new BS.Vector3(...config.boardScale);

        await setupScene();
    };

    // --- Check for BS availability ---
    if (window.BS) {
        initGame();
    } else {
        window.addEventListener("unity-loaded", initGame);
        window.addEventListener("bs-loaded", initGame);
    }

})();