
const pool = require('../config/database');

// ======================================================
// BANDAS DISPONÍVEIS
// ======================================================
exports.bandasDisponiveis = async (req, res) => {
    try {
        const [rows] = await pool.execute(`
            SELECT
                id,
                codigo,
                descricao,
                estoque_total
            FROM bandas
            WHERE ativo = TRUE
            ORDER BY codigo
        `);

        res.json(rows);

    } catch (error) {
        console.error('Erro ao carregar bandas:', error);

        res.status(500).json({
            mensagem: 'Erro ao carregar bandas'
        });
    }
};

// ======================================================
// REGISTRAR PRODUÇÃO
// ======================================================
exports.registrar = async (req, res) => {
    let conn;

    try {
        const { banda_id, quantidade, observacao } = req.body;

        const usuario_id = req.usuario.id;
        const qtd = Number(quantidade);

        // Validações
        if (!banda_id || !Number.isInteger(qtd) || qtd <= 0) {
            return res.status(400).json({
                mensagem: 'Informe uma banda e uma quantidade válida'
            });
        }

        conn = await pool.getConnection();

        await conn.beginTransaction();

        // Busca e bloqueia o estoque da banda
        const [[banda]] = await conn.execute(`
            SELECT estoque_total
            FROM bandas
            WHERE id = ?
            FOR UPDATE
        `, [banda_id]);

        if (!banda) {
            await conn.rollback();

            return res.status(404).json({
                mensagem: 'Banda não encontrada'
            });
        }

        if (Number(banda.estoque_total) < qtd) {
            await conn.rollback();

            return res.status(400).json({
                mensagem: 'Estoque insuficiente'
            });
        }

        // Dá baixa no estoque
        await conn.execute(`
            UPDATE bandas
            SET estoque_total = estoque_total - ?
            WHERE id = ?
        `, [qtd, banda_id]);

        // Registra a produção
        await conn.execute(`
            INSERT INTO producao (
                banda_id,
                usuario_id,
                quantidade,
                observacao
            )
            VALUES (?, ?, ?, ?)
        `, [
            banda_id,
            usuario_id,
            qtd,
            observacao || null
        ]);

        await conn.commit();

        res.json({
            mensagem: 'Produção registrada com sucesso'
        });

    } catch (error) {
        if (conn) {
            await conn.rollback();
        }

        console.error('Erro ao registrar produção:', error);

        res.status(500).json({
            mensagem: 'Erro ao registrar produção'
        });

    } finally {
        if (conn) {
            conn.release();
        }
    }
};

// ======================================================
// HISTÓRICO DE PRODUÇÃO COM PAGINAÇÃO
// ======================================================
exports.historico = async (req, res) => {
    const inicio = Date.now();

    try {
        const limite = 50;

        // Recebe e valida o offset
        const offsetParametro = req.query.offset;

        let offset = 0;

        if (
            offsetParametro !== undefined &&
            offsetParametro !== ''
        ) {
            offset = Number(offsetParametro);

            if (!Number.isSafeInteger(offset) || offset < 0) {
                return res.status(400).json({
                    mensagem: 'Parâmetro de paginação inválido'
                });
            }
        }

        // Busca 51 registros para identificar se existem
        // mais registros além dos 50 exibidos.
        //
        // LIMIT e OFFSET recebem números inteiros validados,
        // evitando problemas com parâmetros preparados no MySQL.
        const [rows] = await pool.execute(`
            SELECT
                p.id,
                b.codigo,
                b.descricao,
                p.quantidade,
                p.observacao,
                p.criado_em
            FROM producao p
            INNER JOIN bandas b
                ON b.id = p.banda_id
            ORDER BY p.id DESC
            LIMIT ${limite + 1} OFFSET ${offset}
        `);

        // Verifica se existe uma próxima página
        const temMais = rows.length > limite;

        // Entrega somente os primeiros 50 registros
        const registros = rows.slice(0, limite);

        console.log(
            `Histórico de produção: ${registros.length} registros | ` +
            `Offset: ${offset} | ` +
            `Tem mais: ${temMais} | ` +
            `Tempo: ${Date.now() - inicio}ms`
        );

        res.json({
            registros,
            temMais
        });

    } catch (error) {
        console.error('Erro ao buscar histórico:', error);

        res.status(500).json({
            mensagem: 'Erro ao buscar histórico'
        });
    }
};

// ======================================================
// CANCELAR PRODUÇÃO
// ======================================================
exports.cancelar = async (req, res) => {
    let conn;

    try {
        const { id } = req.params;

        const usuarioPerfil = req.usuario && req.usuario.perfil
            ? String(req.usuario.perfil).trim().toLowerCase()
            : '';

        conn = await pool.getConnection();

        await conn.beginTransaction();

        // Busca o registro de produção
        const [[producao]] = await conn.execute(`
            SELECT
                id,
                banda_id,
                quantidade,
                criado_em
            FROM producao
            WHERE id = ?
            FOR UPDATE
        `, [id]);

        if (!producao) {
            await conn.rollback();

            return res.status(404).json({
                mensagem: 'Registro de produção não encontrado'
            });
        }

        // Administradores podem cancelar a qualquer momento.
        // Operadores possuem prazo de uma hora.
        if (
            usuarioPerfil !== 'administrador' &&
            usuarioPerfil !== 'admin'
        ) {
            const dataCriacao = new Date(producao.criado_em);
            const agora = new Date();

            const diferencaMilissegundos = agora - dataCriacao;
            const umaHoraEmMs = 60 * 60 * 1000;

            if (diferencaMilissegundos > umaHoraEmMs) {
                await conn.rollback();

                return res.status(403).json({
                    mensagem: 'O prazo limite de 1 hora para cancelamento por operadores expirou. Solicite a um administrador.'
                });
            }
        }

        // Devolve a quantidade ao estoque
        await conn.execute(`
            UPDATE bandas
            SET estoque_total = estoque_total + ?
            WHERE id = ?
        `, [
            producao.quantidade,
            producao.banda_id
        ]);

        // Exclui o lançamento
        await conn.execute(`
            DELETE FROM producao
            WHERE id = ?
        `, [id]);

        await conn.commit();

        res.json({
            mensagem: 'Produção cancelada e estoque estornado com sucesso!'
        });

    } catch (error) {
        if (conn) {
            await conn.rollback();
        }

        console.error('Erro ao cancelar produção:', error);

        res.status(500).json({
            mensagem: 'Erro ao cancelar produção'
        });

    } finally {
        if (conn) {
            conn.release();
        }
    }
};
