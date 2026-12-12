let bandasCache = [];
let buscaBandasConfigurada = false;

// Controle da paginação
let historicoOffset = 0;
let historicoTemMais = false;
let carregandoHistorico = false;

const LIMITE_HISTORICO = 50;

// ======================================================
// INICIALIZAÇÃO
// ======================================================
document.addEventListener('DOMContentLoaded', async () => {
    validarSessao();

    // Inicia o lembrete sonoro
    configurarLembreteSonoro();

    // Solicita que a tela permaneça ligada
    configurarProtecaoTela();

    configurarBuscaBandas();

    const form = document.getElementById('formProducao');

    if (form) {
        form.addEventListener('submit', registrarProducao);
    }

    await Promise.all([
        carregarBandas(),
        carregarHistorico()
    ]);
});

// ======================================================
// SESSÃO
// ======================================================
function getToken() {
    return localStorage.getItem('token');
}

function getUsuario() {
    try {
        const data = localStorage.getItem('usuario');
        return data ? JSON.parse(data) : null;
    } catch (error) {
        return null;
    }
}

function validarSessao() {
    const token = getToken();

    if (!token) {
        alert('Sessão expirada. Faça login novamente.');
        window.location.href = 'login.html';
    }
}

// ======================================================
// REQUISIÇÃO PADRÃO
// ======================================================
async function requisicao(url, opcoes = {}) {
    const token = getToken();

    const response = await fetch(url, {
        ...opcoes,
        headers: {
            ...(opcoes.headers || {}),
            Authorization: `Bearer ${token}`
        }
    });

    let dados;

    try {
        dados = await response.json();
    } catch (error) {
        throw new Error('Resposta inválida do servidor.');
    }

    if (!response.ok) {
        throw new Error(
            dados.mensagem ||
            dados.message ||
            'Erro ao comunicar com o servidor.'
        );
    }

    return dados;
}

// ======================================================
// CARREGAR BANDAS
// ======================================================
async function carregarBandas() {
    try {
        const bandas = await requisicao(`${API}/producao/bandas`);

        bandasCache = Array.isArray(bandas) ? bandas : [];

        return bandasCache;

    } catch (error) {
        console.error('Erro ao carregar bandas:', error);

        alert(error.message || 'Erro ao carregar bandas.');

        return [];
    }
}

// ======================================================
// BUSCA DE BANDAS
// ======================================================
function configurarBuscaBandas() {
    const campoBusca = document.getElementById('bandaBusca');
    const resultado = document.getElementById('resultadoBandas');

    if (!campoBusca || !resultado || buscaBandasConfigurada) {
        return;
    }

    buscaBandasConfigurada = true;

    campoBusca.addEventListener('input', () => {
        const termo = campoBusca.value.toLowerCase().trim();

        const campoBanda = document.getElementById('banda');

        if (campoBanda) {
            campoBanda.value = '';
        }

        if (!termo) {
            resultado.style.display = 'none';
            resultado.innerHTML = '';
            return;
        }

        const filtradas = bandasCache.filter(banda =>
            String(banda.codigo || '').toLowerCase().includes(termo) ||
            String(banda.descricao || '').toLowerCase().includes(termo)
        );

        renderizarResultadosBandas(filtradas);
    });

    document.addEventListener('click', (event) => {
        if (
            !campoBusca.contains(event.target) &&
            !resultado.contains(event.target)
        ) {
            resultado.style.display = 'none';
        }
    });
}

// ======================================================
// RENDERIZAR RESULTADOS DA BUSCA
// ======================================================
function renderizarResultadosBandas(bandas) {
    const resultado = document.getElementById('resultadoBandas');

    if (!resultado) return;

    resultado.innerHTML = '';

    if (!bandas.length) {
        const item = document.createElement('div');

        item.className = 'item-banda text-muted';
        item.textContent = 'Nenhuma banda encontrada';

        resultado.appendChild(item);
        resultado.style.display = 'block';

        return;
    }

    bandas.forEach(banda => {
        const item = document.createElement('div');
        item.className = 'item-banda';

        const codigo = document.createElement('div');
        codigo.className = 'banda-codigo';
        codigo.textContent = banda.codigo || '';

        const descricao = document.createElement('div');
        descricao.className = 'banda-descricao';
        descricao.textContent = banda.descricao || '';

        const estoque = document.createElement('div');
        estoque.className = 'banda-estoque';
        estoque.textContent = `Estoque: ${banda.estoque_total}`;

        item.appendChild(codigo);
        item.appendChild(descricao);
        item.appendChild(estoque);

        item.addEventListener('click', () => {
            selecionarBanda(banda.id);
        });

        resultado.appendChild(item);
    });

    resultado.style.display = 'block';
}

// ======================================================
// SELECIONAR BANDA
// ======================================================
function selecionarBanda(id) {
    const banda = bandasCache.find(
        item => Number(item.id) === Number(id)
    );

    if (!banda) return;

    document.getElementById('bandaBusca').value =
        `${banda.codigo} - ${banda.descricao || ''}`;

    document.getElementById('banda').value = banda.id;

    const resultado = document.getElementById('resultadoBandas');

    if (resultado) {
        resultado.style.display = 'none';
        resultado.innerHTML = '';
    }
}

// ======================================================
// CARREGAR HISTÓRICO INICIAL
// ======================================================
async function carregarHistorico() {
    if (carregandoHistorico) return;

    carregandoHistorico = true;

    const tabela = document.getElementById('tabelaHistorico');
    const botao = document.getElementById('btnCarregarMais');

    historicoOffset = 0;
    historicoTemMais = false;

    if (botao) {
        botao.hidden = true;
        botao.disabled = true;
        botao.textContent = 'Carregar mais';
    }

    if (tabela) {
        tabela.innerHTML = `
            <tr>
                <td colspan="6" class="text-center text-muted py-4">
                    Carregando histórico...
                </td>
            </tr>
        `;
    }

    try {
        const dados = await requisicao(
            `${API}/producao/historico?offset=0`
        );

        const registros = Array.isArray(dados.registros)
            ? dados.registros
            : [];

        historicoOffset = registros.length;
        historicoTemMais = dados.temMais === true;

        if (!registros.length) {
            tabela.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center text-muted py-4">
                        Nenhum registro encontrado
                    </td>
                </tr>
            `;

            return;
        }

        renderizarHistorico(registros, false);

    } catch (error) {
        console.error('Erro ao carregar histórico:', error);

        if (tabela) {
            tabela.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center text-danger py-4">
                        Erro ao carregar histórico
                    </td>
                </tr>
            `;
        }

        alert(error.message || 'Erro ao carregar histórico.');

    } finally {
        carregandoHistorico = false;
        atualizarBotaoHistorico();
    }
}

// ======================================================
// CARREGAR MAIS REGISTROS
// ======================================================
async function carregarMaisHistorico() {
    if (carregandoHistorico || !historicoTemMais) {
        return;
    }

    carregandoHistorico = true;

    const botao = document.getElementById('btnCarregarMais');

    if (botao) {
        botao.disabled = true;
        botao.textContent = 'Carregando...';
    }

    try {
        const dados = await requisicao(
            `${API}/producao/historico?offset=${historicoOffset}`
        );

        const registros = Array.isArray(dados.registros)
            ? dados.registros
            : [];

        if (registros.length > 0) {
            renderizarHistorico(registros, true);

            historicoOffset += registros.length;
        }

        historicoTemMais = dados.temMais === true;

        if (!registros.length) {
            historicoTemMais = false;
        }

    } catch (error) {
        console.error('Erro ao carregar mais registros:', error);

        alert(error.message || 'Erro ao carregar mais registros.');

    } finally {
        carregandoHistorico = false;
        atualizarBotaoHistorico();
    }
}

// ======================================================
// RENDERIZAR HISTÓRICO
// ======================================================
function renderizarHistorico(registros, adicionar = false) {
    const tabela = document.getElementById('tabelaHistorico');

    if (!tabela) return;

    if (!adicionar) {
        tabela.innerHTML = '';
    }

    registros.forEach(item => {
        const linha = document.createElement('tr');

        const data = document.createElement('td');

        const dataCriacao = new Date(item.criado_em);

        data.textContent = isNaN(dataCriacao.getTime())
            ? '-'
            : dataCriacao.toLocaleString('pt-BR');

        const codigo = document.createElement('td');
        codigo.textContent = item.codigo || '';

        const descricao = document.createElement('td');
        descricao.textContent = item.descricao || '';

        const quantidade = document.createElement('td');
        quantidade.textContent = item.quantidade;

        const observacao = document.createElement('td');
        observacao.textContent = item.observacao || '';

        const acoes = document.createElement('td');
        acoes.className = 'text-center';

        const botaoCancelar = document.createElement('button');

        botaoCancelar.type = 'button';
        botaoCancelar.className = 'btn btn-sm btn-danger';
        botaoCancelar.textContent = 'Cancelar';

        botaoCancelar.addEventListener('click', () => {
            cancelarProducao(item.id);
        });

        acoes.appendChild(botaoCancelar);

        linha.appendChild(data);
        linha.appendChild(codigo);
        linha.appendChild(descricao);
        linha.appendChild(quantidade);
        linha.appendChild(observacao);
        linha.appendChild(acoes);

        tabela.appendChild(linha);
    });
}

// ======================================================
// ATUALIZAR BOTÃO CARREGAR MAIS
// ======================================================
function atualizarBotaoHistorico() {
    const botao = document.getElementById('btnCarregarMais');

    if (!botao) return;

    botao.hidden = !historicoTemMais;
    botao.disabled = carregandoHistorico;
    botao.textContent = carregandoHistorico
        ? 'Carregando...'
        : 'Carregar mais';
}

// ======================================================
// REGISTRAR PRODUÇÃO
// ======================================================
async function registrarProducao(event) {
    event.preventDefault();

    const token = getToken();

    if (!token) {
        alert('Sessão expirada. Faça login novamente.');
        window.location.href = 'login.html';
        return;
    }

    const bandaId = document.getElementById('banda').value;

    const quantidade = Number(
        document.getElementById('quantidade').value
    );

    const observacao = document.getElementById('observacao').value.trim();

    if (!bandaId) {
        alert('Selecione uma banda na busca.');
        return;
    }

    if (!Number.isInteger(quantidade) || quantidade <= 0) {
        alert('Informe uma quantidade válida.');
        return;
    }

    const botaoEnviar = document.querySelector(
        '#formProducao button[type="submit"]'
    );

    try {
        if (botaoEnviar) {
            botaoEnviar.disabled = true;
            botaoEnviar.textContent = 'Registrando...';
        }

        const resultado = await requisicao(`${API}/producao`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                banda_id: bandaId,
                quantidade,
                observacao
            })
        });

        alert(
            resultado.mensagem ||
            resultado.message ||
            'Produção registrada com sucesso!'
        );

        document.getElementById('formProducao').reset();
        document.getElementById('banda').value = '';

        const resultadoBandas = document.getElementById('resultadoBandas');

        if (resultadoBandas) {
            resultadoBandas.innerHTML = '';
            resultadoBandas.style.display = 'none';
        }

        await Promise.all([
            carregarBandas(),
            carregarHistorico()
        ]);

    } catch (error) {
        console.error('Erro ao registrar produção:', error);

        alert(error.message || 'Erro ao registrar produção.');

    } finally {
        if (botaoEnviar) {
            botaoEnviar.disabled = false;
            botaoEnviar.textContent = 'Registrar Produção';
        }
    }
}

// ======================================================
// CANCELAR PRODUÇÃO
// ======================================================
async function cancelarProducao(id) {
    const confirmar = confirm(
        'Tem certeza que deseja cancelar esta produção? A quantidade retornará ao estoque.'
    );

    if (!confirmar) return;

    try {
        const resultado = await requisicao(
            `${API}/producao/${id}`,
            {
                method: 'DELETE'
            }
        );

        alert(
            resultado.mensagem ||
            'Produção cancelada e estoque estornado com sucesso!'
        );

        await Promise.all([
            carregarBandas(),
            carregarHistorico()
        ]);

    } catch (error) {
        console.error('Erro ao cancelar produção:', error);

        alert(error.message || 'Erro ao processar o cancelamento.');
    }
}

// ======================================================
// NAVEGAÇÃO E LOGOUT
// ======================================================
function voltarDashboard() {
    window.location.href = 'dashboard.html';
}

function sairSistema() {
    logout();
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    localStorage.removeItem('perfil');
    localStorage.removeItem('nome');

    window.location.href = 'login.html';
}

// ======================================================
// PROTEÇÃO DE TELA - WAKE LOCK
// Compatível com navegadores que oferecem a API.
// No iPhone/Safari, o recurso pode não estar disponível.
// ======================================================

let wakeLockAtivo = null;
let solicitandoWakeLock = false;
let wakeLockAutorizado = false;

function configurarProtecaoTela() {

    // A tentativa inicial acontece no primeiro gesto do operador,
    // pois alguns navegadores exigem interação para liberar o recurso.
    const ativarProtecao = () => {
        wakeLockAutorizado = true;
        solicitarWakeLock();
    };

    document.addEventListener('pointerdown', ativarProtecao, true);
    document.addEventListener('touchend', ativarProtecao, {
        capture: true,
        passive: true
    });
    document.addEventListener('keydown', ativarProtecao, true);

    // Quando a página voltar a ficar visível, tenta recuperar a proteção.
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && wakeLockAutorizado) {
            solicitarWakeLock();
        }
    });

    window.addEventListener('focus', () => {
        if (wakeLockAutorizado) {
            solicitarWakeLock();
        }
    });
}

async function solicitarWakeLock() {

    if (document.hidden) return;
    if (!wakeLockAutorizado) return;
    if (wakeLockAtivo || solicitandoWakeLock) return;

    if (!('wakeLock' in navigator)) {
        console.warn(
            'Este navegador não oferece suporte ao Wake Lock. ' +
            'No iPhone/Safari, a tela poderá bloquear normalmente.'
        );
        return;
    }

    solicitandoWakeLock = true;

    try {
        wakeLockAtivo = await navigator.wakeLock.request('screen');

        console.log('Proteção de tela ativada.');

        wakeLockAtivo.addEventListener('release', () => {
            wakeLockAtivo = null;
            console.log('Proteção de tela liberada pelo navegador.');
        });

    } catch (error) {
        wakeLockAtivo = null;
        console.warn(
            'Não foi possível manter a tela ativa:',
            error
        );
    } finally {
        solicitandoWakeLock = false;
    }
}

// ======================================================
// LEMBRETE SONORO AUTOMÁTICO DE PRODUÇÃO
// ======================================================

// Intervalo entre os lembretes: 1 minuto (teste)
const INTERVALO_ALERTA = 30 * 60 * 1000;

// Controle do áudio e do lembrete
let contextoAudio = null;
let audioLiberado = false;
let alertaAtivo = false;

let temporizadorAlerta = null;
let repeticaoSonora = null;

let proximoAlerta = 0;

// Osciladores ativos, para interromper o som
let sonsAtivos = new Set();

// ======================================================
// CONFIGURAR LEMBRETE
// ======================================================
function configurarLembreteSonoro() {

    if (proximoAlerta) return;

    // Primeiro alerta após 1 minuto da abertura da tela (teste)
    proximoAlerta = Date.now() + INTERVALO_ALERTA;

    const botaoOK = document.getElementById('btnConfirmarAlerta');

    if (botaoOK) {
        botaoOK.addEventListener('click', confirmarAlerta);
    }

    // O navegador exige uma interação do usuário para liberar o áudio.
    document.addEventListener('pointerdown', liberarAudio, true);
    document.addEventListener('touchend', liberarAudio, {
        capture: true,
        passive: true
    });
    document.addEventListener('keydown', liberarAudio, true);

    // Verifica se o horário do alerta passou enquanto a aba estava oculta.
    document.addEventListener(
        'visibilitychange',
        verificarAlertaAoRetornar
    );

    // Impede fechar o alerta usando ESC.
    document.addEventListener(
        'keydown',
        impedirFechamentoAlerta
    );

    agendarAlerta();
}

// ======================================================
// LIBERAR ÁUDIO NO PRIMEIRO GESTO DO USUÁRIO
// Safari iOS e Chrome Android exigem interação do usuário.
// ======================================================
function liberarAudio() {

    // Aproveita o mesmo gesto para solicitar a tela sempre ativa,
    // quando o navegador oferecer suporte.
    wakeLockAutorizado = true;
    solicitarWakeLock();

    if (audioLiberado) return;

    const AudioContextAPI =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextAPI) {
        console.error('Áudio não suportado por este navegador.');
        return;
    }

    try {
        if (!contextoAudio) {
            contextoAudio = new AudioContextAPI();
        }

        // A chamada de resume é iniciada diretamente no gesto do usuário.
        // Isso é importante especialmente para o Safari do iPhone.
        const retomada = contextoAudio.resume();

        // Pequeno sinal silencioso para inicializar o mecanismo de áudio.
        // Não produz som audível nem exige botão adicional.
        if (contextoAudio.state !== 'running') {
            const osciladorSilencioso = contextoAudio.createOscillator();
            const volumeSilencioso = contextoAudio.createGain();

            volumeSilencioso.gain.value = 0;
            osciladorSilencioso.connect(volumeSilencioso);
            volumeSilencioso.connect(contextoAudio.destination);
            osciladorSilencioso.start();
            osciladorSilencioso.stop(contextoAudio.currentTime + 0.02);
        }

        Promise.resolve(retomada).then(() => {

            if (contextoAudio && contextoAudio.state === 'running') {
                audioLiberado = true;

                document.removeEventListener(
                    'pointerdown',
                    liberarAudio,
                    true
                );

                document.removeEventListener(
                    'touchend',
                    liberarAudio,
                    true
                );

                document.removeEventListener(
                    'keydown',
                    liberarAudio,
                    true
                );

                console.log('Áudio da produção liberado.');

                if (alertaAtivo) {
                    iniciarRepeticaoSonora();
                }
            }

        }).catch(error => {
            console.warn(
                'O navegador ainda não liberou o áudio. ' +
                'Tente tocar novamente na tela.',
                error
            );
        });

    } catch (error) {
        console.error('Erro ao liberar áudio:', error);
    }
}

// ======================================================
// AGENDAR ALERTA
// ======================================================
function agendarAlerta() {

    clearTimeout(temporizadorAlerta);

    const tempoRestante = Math.max(
        0,
        proximoAlerta - Date.now()
    );

    temporizadorAlerta = setTimeout(() => {
        abrirAlertaProducao();
    }, tempoRestante);
}

// ======================================================
// ABRIR ALERTA NA TELA
// ======================================================
function abrirAlertaProducao() {

    if (alertaAtivo) return;

    alertaAtivo = true;

    const modal = document.getElementById('modalAlertaProducao');
    const botaoOK = document.getElementById('btnConfirmarAlerta');

    if (modal) {
        modal.style.display = 'flex';
        modal.setAttribute('aria-hidden', 'false');
    }

    if (botaoOK) {
        botaoOK.focus();
    }

    if (audioLiberado) {
        iniciarRepeticaoSonora();
    }

    console.log('Alerta de produção iniciado.');
}

// ======================================================
// IMPEDIR FECHAMENTO DO ALERTA PELO TECLADO
// ======================================================
function impedirFechamentoAlerta(event) {

    if (!alertaAtivo) return;

    if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
    }
}

// ======================================================
// INICIAR REPETIÇÃO SONORA
// ======================================================
function iniciarRepeticaoSonora() {

    if (!audioLiberado || !alertaAtivo) return;

    if (repeticaoSonora) return;

    tocarSequenciaSonora();

    repeticaoSonora = setInterval(() => {

        if (alertaAtivo) {
            tocarSequenciaSonora();
        }

    }, 1800);
}

// ======================================================
// TOCAR SEQUÊNCIA DE SONS
// ======================================================
function tocarSequenciaSonora() {

    if (!contextoAudio || contextoAudio.state !== 'running') {
        return;
    }

    if (!alertaAtivo) return;

    try {

        const frequencias = [1000, 1250, 1000];

        frequencias.forEach((frequencia, indice) => {

            const oscilador = contextoAudio.createOscillator();
            const volume = contextoAudio.createGain();

            const inicio =
                contextoAudio.currentTime + (indice * 0.40);

            oscilador.type = 'square';

            oscilador.frequency.setValueAtTime(
                frequencia,
                inicio
            );

            volume.gain.setValueAtTime(0, inicio);

            volume.gain.linearRampToValueAtTime(
                0.8,
                inicio + 0.04
            );

            volume.gain.setValueAtTime(
                0.8,
                inicio + 0.27
            );

            volume.gain.linearRampToValueAtTime(
                0,
                inicio + 0.35
            );

            oscilador.connect(volume);
            volume.connect(contextoAudio.destination);

            sonsAtivos.add(oscilador);

            oscilador.onended = () => {

                sonsAtivos.delete(oscilador);

                oscilador.disconnect();
                volume.disconnect();

            };

            oscilador.start(inicio);
            oscilador.stop(inicio + 0.36);

        });

    } catch (error) {
        console.error('Erro no alerta sonoro:', error);
    }
}

// ======================================================
// PARAR TODOS OS SONS IMEDIATAMENTE
// ======================================================
function pararTodosOsSons() {

    sonsAtivos.forEach(oscilador => {

        try {
            oscilador.stop();
        } catch (error) {
            // O som pode já ter terminado.
        }

    });

    sonsAtivos.clear();
}

// ======================================================
// CONFIRMAR ALERTA PELO BOTÃO OK
// ======================================================
function confirmarAlerta() {

    clearInterval(repeticaoSonora);
    repeticaoSonora = null;

    pararTodosOsSons();

    alertaAtivo = false;

    const modal = document.getElementById('modalAlertaProducao');

    if (modal) {
        modal.style.display = 'none';
        modal.setAttribute('aria-hidden', 'true');
    }

    // Nova contagem de 1 minuto a partir do OK (teste)
    proximoAlerta = Date.now() + INTERVALO_ALERTA;

    agendarAlerta();

    console.log(
        'Alerta confirmado. Próximo lembrete em 1 minuto.'
    );
}

// ======================================================
// VERIFICAR ALERTA AO VOLTAR PARA A TELA
// ======================================================
function verificarAlertaAoRetornar() {

    if (document.hidden) return;

    if (alertaAtivo) return;

    if (Date.now() >= proximoAlerta) {
        abrirAlertaProducao();
    }
}