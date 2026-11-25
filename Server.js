const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const session = require('express-session');
const cors = require('cors');


const app = express();
app.use(express.json());
app.use(cors({ origin: true, credentials: true }));

app.use(session({
  secret: 'chave-secreta-agenda-escolar',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false } // Use true se rodar com HTTPS
}));

// Conexão com o MySQL
const db = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'agenda_escolar'
});

// Middleware para proteger rotas da agenda (RN02)
function autenticar(req, res, next) {
  if (!req.session.aluno) {
    return res.status(401).json({ erro: 'Acesso negado. Faça login.' });
  }
  next();
}

// RN01 · Cadastro
app.post('/api/cadastro', async (req, res) => {
  const { nome, email, senha } = req.body;

  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
  }

  try {
    const [existente] = await db.query('SELECT id FROM alunos WHERE email = ?', [email]);
    if (existente.length > 0) {
      return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
    }

    const senhaHash = await bcrypt.hash(senha, 10);
    await db.query(
      'INSERT INTO alunos (nome, email, senha) VALUES (?, ?, ?)',
      [nome, email, senhaHash]
    );

    res.status(201).json({ mensagem: 'Cadastro realizado com sucesso!' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro interno no servidor.' });
  }
});

// RN02 · Acesso (Login e Logout)
app.post('/api/login', async (req, res) => {
  const { email, senha } = req.body;

  try {
    const [rows] = await db.query('SELECT * FROM alunos WHERE email = ?', [email]);
    const aluno = rows[0];

    if (!aluno || !(await bcrypt.compare(senha, aluno.senha))) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }

    req.session.aluno = { id: aluno.id, nome: aluno.nome, email: aluno.email };
    res.json({ mensagem: 'Login realizado!', aluno: req.session.aluno });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao realizar login.' });
  }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ mensagem: 'Sessão encerrada.' });
});

// RN04 · Consulta (Ordenada por data crescente)
app.get('/api/tarefas', autenticar, async (req, res) => {
  try {
    const [tarefas] = await db.query(
      'SELECT * FROM tarefas WHERE aluno_id = ? ORDER BY data_entrega ASC',
      [req.session.aluno.id]
    );
    res.json({ tarefas, emailAluno: req.session.aluno.email });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar tarefas.' });
  }
});

// RN03 e RN06 · Criar Tarefa + Lembrete
app.post('/api/tarefas', autenticar, async (req, res) => {
  const { titulo, tipo, data_entrega, descricao, lembrete } = req.body;
  const tiposValidos = ['Prova', 'Trabalho', 'Outra'];

  if (!titulo || !tiposValidos.includes(tipo) || !data_entrega || isNaN(Date.parse(data_entrega))) {
    return res.status(400).json({ erro: 'Preencha título, tipo válido e data de entrega.' });
  }

  const querLembrete = Boolean(lembrete);

  try {
    await db.query(
      'INSERT INTO tarefas (aluno_id, titulo, tipo, data_entrega, descricao, lembrete) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.aluno.id, titulo, tipo, data_entrega, descricao || null, querLembrete]
    );

    res.status(201).json({
      mensagem: 'Tarefa salva!',
      lembreteInfo: querLembrete ? {
        destinatario: req.session.aluno.email,
        titulo,
        data: data_entrega
      } : null
    });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao salvar tarefa.' });
  }
});

// RN05 e RN06 · Editar Tarefa
app.put('/api/tarefas/:id', autenticar, async (req, res) => {
  const { titulo, tipo, data_entrega, descricao, lembrete } = req.body;
  const { id } = req.params;

  if (!titulo || !['Prova', 'Trabalho', 'Outra'].includes(tipo) || !data_entrega) {
    return res.status(400).json({ erro: 'Dados inválidos para edição.' });
  }

  try {
    const [resultado] = await db.query(
      'UPDATE tarefas SET titulo = ?, tipo = ?, data_entrega = ?, descricao = ?, lembrete = ? WHERE id = ? AND aluno_id = ?',
      [titulo, tipo, data_entrega, descricao || null, Boolean(lembrete), id, req.session.aluno.id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: 'Tarefa não encontrada.' });
    }

    res.json({
      mensagem: 'Tarefa atualizada!',
      lembreteInfo: lembrete ? {
        destinatario: req.session.aluno.email,
        titulo,
        data: data_entrega
      } : null
    });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao atualizar tarefa.' });
  }
});

// RN05 · Excluir Tarefa
app.delete('/api/tarefas/:id', autenticar, async (req, res) => {
  try {
    const [resultado] = await db.query(
      'DELETE FROM tarefas WHERE id = ? AND aluno_id = ?',
      [req.params.id, req.session.aluno.id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: 'Tarefa não encontrada.' });
    }
    res.json({ mensagem: 'Tarefa excluída.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao excluir tarefa.' });
  }
});

app.listen(3000, () => console.log('Servidor rodando na porta 3000'));
