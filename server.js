const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'agendaEscola'
});

db.connect((erro) => {
  if (erro) {
    console.error('Erro ao conectar no MySQL:', erro.message);
    return;
  }
  console.log('Conectado ao MySQL com sucesso!');
});

// Rota principal garantindo o carregamento do index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// RN01: Cadastrar aluno
app.post('/api/cadastro', (req, res) => {
  const { nome, email, senha } = req.body;
  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios.' });
  }

  const sql = 'INSERT INTO Aluno (NOME, EMAIL, SENHA) VALUES (?, ?, ?)';
  db.query(sql, [nome, email, senha], (erro) => {
    if (erro) {
      if (erro.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ erro: 'Este e-mail já está cadastrado.' });
      }
      return res.status(500).json({ erro: 'Erro ao cadastrar aluno: ' + erro.message });
    }
    res.json({ mensagem: 'Conta criada com sucesso!' });
  });
});

// RN02: Login do aluno
app.post('/api/login', (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) {
    return res.status(400).json({ erro: 'Informe e-mail e senha.' });
  }

  const sql = 'SELECT ID, NOME, EMAIL FROM Aluno WHERE EMAIL = ? AND SENHA = ?';
  db.query(sql, [email, senha], (erro, resultados) => {
    if (erro) return res.status(500).json({ erro: 'Erro no servidor: ' + erro.message });
    if (resultados.length === 0) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }
    res.json({ aluno: resultados[0] });
  });
});

// RN04: Listar tarefas do aluno em ordem crescente de data de entrega
app.get('/api/tarefas/:idAluno', (req, res) => {
  const { idAluno } = req.params;
  const sql = 'SELECT * FROM Tarefa WHERE ID_aluno = ? ORDER BY DATAENTREGA ASC';

  db.query(sql, [idAluno], (erro, resultados) => {
    if (erro) return res.status(500).json({ erro: 'Erro ao buscar tarefas.' });
    res.json(resultados);
  });
});

// RN03 e RN06: Criar nova tarefa
app.post('/api/tarefas', (req, res) => {
  const { id_aluno, titulo, tipo, data_entrega, descricao, lembrete } = req.body;
  if (!id_aluno || !titulo || !tipo || !data_entrega) {
    return res.status(400).json({ erro: 'Título, tipo e data de entrega são obrigatórios.' });
  }

  const sql = 'INSERT INTO Tarefa (ID_aluno, TITULO, TIPO, DATAENTREGA, DESCRICAO, LEMBRETE) VALUES (?, ?, ?, ?, ?, ?)';
  db.query(sql, [id_aluno, titulo, tipo, data_entrega, descricao || '', lembrete ? 1 : 0], (erro) => {
    if (erro) return res.status(500).json({ erro: 'Erro ao salvar tarefa.' });
    res.json({ mensagem: 'Tarefa salva com sucesso!' });
  });
});

// RN05: Editar tarefa existente
app.put('/api/tarefas/:id', (req, res) => {
  const { id } = req.params;
  const { id_aluno, titulo, tipo, data_entrega, descricao, lembrete } = req.body;

  const sql = 'UPDATE Tarefa SET TITULO = ?, TIPO = ?, DATAENTREGA = ?, DESCRICAO = ?, LEMBRETE = ? WHERE ID = ? AND ID_aluno = ?';
  db.query(sql, [titulo, tipo, data_entrega, descricao || '', lembrete ? 1 : 0, id, id_aluno], (erro) => {
    if (erro) return res.status(500).json({ erro: 'Erro ao atualizar tarefa.' });
    res.json({ mensagem: 'Tarefa atualizada com sucesso!' });
  });
});

// RN05: Excluir tarefa
app.delete('/api/tarefas/:id/:idAluno', (req, res) => {
  const { id, idAluno } = req.params;
  const sql = 'DELETE FROM Tarefa WHERE ID = ? AND ID_aluno = ?';

  db.query(sql, [id, idAluno], (erro) => {
    if (erro) return res.status(500).json({ erro: 'Erro ao excluir tarefa.' });
    res.json({ mensagem: 'Tarefa excluída com sucesso!' });
  });
});

app.listen(3000, () => {
  console.log('Servidor rodando em http://localhost:3000');
});
