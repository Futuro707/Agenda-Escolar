const path = require('path');
const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const session = require('express-session');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || 'chave-secreta-agenda-escolar-local',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax'
  }
}));

const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'agenda_escolar'
});

function autenticar(req, res, next) {
  if (!req.session.aluno) {
    return res.status(401).json({ erro: 'Acesso negado. Faça login.' });
  }
  next();
}

app.use(express.static(__dirname));

app.post('/api/cadastro', async (req, res) => {
  const nome = String(req.body.nome || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');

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
    console.error(err);
    res.status(500).json({ erro: 'Erro interno no servidor.' });
  }
});

app.post('/api/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');

  try {
    const [rows] = await db.query('SELECT * FROM alunos WHERE email = ?', [email]);
    const aluno = rows[0];

    if (!aluno || !(await bcrypt.compare(senha, aluno.senha))) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }

    req.session.aluno = { id: aluno.id, nome: aluno.nome, email: aluno.email };
    req.session.save((err) => {
      if (err) return res.status(500).json({ erro: 'Erro ao criar sessão.' });
      res.json({ mensagem: 'Login realizado!', aluno: req.session.aluno });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao realizar login.' });
  }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ erro: 'Erro ao encerrar sessão.' });
    res.clearCookie('connect.sid');
    res.json({ mensagem: 'Sessão encerrada.' });
  });
});

app.get('/api/tarefas', autenticar, async (req, res) => {
  try {
    const [tarefas] = await db.query(
      'SELECT * FROM tarefas WHERE aluno_id = ? ORDER BY data_entrega ASC',
      [req.session.aluno.id]
    );
    res.json({ tarefas, emailAluno: req.session.aluno.email });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar tarefas.' });
  }
});

app.post('/api/tarefas', autenticar, async (req, res) => {
  const titulo = String(req.body.titulo || '').trim();
  const tipo = req.body.tipo;
  const data_entrega = req.body.data_entrega;
  const descricao = String(req.body.descricao || '').trim();
  const tiposValidos = ['Prova', 'Trabalho', 'Outra'];

  if (!titulo || !tiposValidos.includes(tipo) || !data_entrega || isNaN(Date.parse(data_entrega))) {
    return res.status(400).json({ erro: 'Preencha título, tipo válido e data de entrega.' });
  }

  const querLembrete = Boolean(req.body.lembrete);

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
    console.error(err);
    res.status(500).json({ erro: 'Erro ao salvar tarefa.' });
  }
});

app.put('/api/tarefas/:id', autenticar, async (req, res) => {
  const titulo = String(req.body.titulo || '').trim();
  const tipo = req.body.tipo;
  const data_entrega = req.body.data_entrega;
  const descricao = String(req.body.descricao || '').trim();
  const id = req.params.id;

  if (!titulo || !['Prova', 'Trabalho', 'Outra'].includes(tipo) || !data_entrega || isNaN(Date.parse(data_entrega))) {
    return res.status(400).json({ erro: 'Dados inválidos para edição.' });
  }

  try {
    const [resultado] = await db.query(
      'UPDATE tarefas SET titulo = ?, tipo = ?, data_entrega = ?, descricao = ?, lembrete = ? WHERE id = ? AND aluno_id = ?',
      [titulo, tipo, data_entrega, descricao || null, Boolean(req.body.lembrete), id, req.session.aluno.id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: 'Tarefa não encontrada.' });
    }

    res.json({
      mensagem: 'Tarefa atualizada!',
      lembreteInfo: req.body.lembrete ? {
        destinatario: req.session.aluno.email,
        titulo,
        data: data_entrega
      } : null
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao atualizar tarefa.' });
  }
});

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
    console.error(err);
    res.status(500).json({ erro: 'Erro ao excluir tarefa.' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'Index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
