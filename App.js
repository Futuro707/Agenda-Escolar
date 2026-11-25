const API_URL = 'http://localhost:3000/api';
let tarefaEditandoId = null;

// Função auxiliar para requisições com sessão (cookies)
async function apiFetch(endpoint, options = {}) {
  const res = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.erro || 'Erro na requisição');
  return data;
}

// RN01 · Cadastro
document.getElementById('form-cadastro')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = document.getElementById('cad-nome').value.trim();
  const email = document.getElementById('cad-email').value.trim();
  const senha = document.getElementById('cad-senha').value;

  if (!nome || !email || !senha) {
    return alert('Todos os campos são obrigatórios.');
  }

  try {
    const res = await apiFetch('/cadastro', {
      method: 'POST',
      body: JSON.stringify({ nome, email, senha })
    });
    alert(res.mensagem);
    e.target.reset();
  } catch (err) {
    alert(err.message);
  }
});

// RN02 · Login
document.getElementById('form-login')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const senha = document.getElementById('login-senha').value;

  try {
    await apiFetch('/login', {
      method: 'POST',
      body: JSON.stringify({ email, senha })
    });
    // Aqui você alterna a visibilidade das telas no seu HTML/CSS
    document.getElementById('tela-auth').hidden = true;
    document.getElementById('tela-agenda').hidden = false;
    carregarTarefas();
  } catch (err) {
    alert(err.message);
  }
});

// RN02 · Sair
document.getElementById('btn-sair')?.addEventListener('click', async () => {
  await apiFetch('/logout', { method: 'POST' });
  document.getElementById('tela-agenda').hidden = true;
  document.getElementById('tela-auth').hidden = false;
  document.getElementById('previa-lembrete').innerHTML = '';
});

// RN04 · Consultar e Renderizar Tarefas
async function carregarTarefas() {
  const container = document.getElementById('lista-tarefas');
  try {
    const { tarefas } = await apiFetch('/tarefas');

    if (tarefas.length === 0) {
      container.innerHTML = '<p>Você ainda não tem tarefas cadastradas</p>';
      return;
    }

    container.innerHTML = tarefas.map(t => {
      const dataFormatada = new Date(t.data_entrega).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
      return `
        <div class="tarefa-item">
          <strong>${t.titulo}</strong> (${t.tipo}) - Entrega: ${dataFormatada}
          ${t.descricao ? `<p>${t.descricao}</p>` : ''}
          ${t.lembrete ? `<small>🔔 Lembrete ativo</small>` : ''}
          <div>
            <button onclick='prepararEdicao(${JSON.stringify(t)})'>Editar</button>
            <button onclick="excluirTarefa(${t.id})">Excluir</button>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    alert(err.message);
  }
}

// RN03, RN05 e RN06 · Salvar (Criar ou Editar) Tarefa + Simulação de Lembrete
document.getElementById('form-tarefa')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    titulo: document.getElementById('tarefa-titulo').value.trim(),
    tipo: document.getElementById('tarefa-tipo').value,
    data_entrega: document.getElementById('tarefa-data').value,
    descricao: document.getElementById('tarefa-descricao').value.trim(),
    lembrete: document.getElementById('tarefa-lembrete').checked
  };

  try {
    const endpoint = tarefaEditandoId ? `/tarefas/${tarefaEditandoId}` : '/tarefas';
    const method = tarefaEditandoId ? 'PUT' : 'POST';

    const res = await apiFetch(endpoint, {
      method,
      body: JSON.stringify(payload)
    });

    // RN06 · Exibir prévia da simulação do lembrete
    const boxPrevia = document.getElementById('previa-lembrete');
    if (res.lembreteInfo) {
      const dataBr = new Date(res.lembreteInfo.data).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
      boxPrevia.innerHTML = `
        <div class="aviso-lembrete">
          <strong>Lembrete solicitado</strong>
          <p><strong>Destinatário:</strong> ${res.lembreteInfo.destinatario}</p>
          <p><strong>Título:</strong> ${res.lembreteInfo.titulo}</p>
          <p><strong>Data:</strong> ${dataBr}</p>
        </div>
      `;
    } else {
      boxPrevia.innerHTML = '';
    }

    tarefaEditandoId = null;
    e.target.reset();
    carregarTarefas();
  } catch (err) {
    alert(err.message);
  }
});

// RN05 · Preencher formulário para edição
window.prepararEdicao = (tarefa) => {
  tarefaEditandoId = tarefa.id;
  document.getElementById('tarefa-titulo').value = tarefa.titulo;
  document.getElementById('tarefa-tipo').value = tarefa.tipo;
  document.getElementById('tarefa-data').value = tarefa.data_entrega.split('T')[0];
  document.getElementById('tarefa-descricao').value = tarefa.descricao || '';
  document.getElementById('tarefa-lembrete').checked = Boolean(tarefa.lembrete);
};

// RN05 · Excluir com confirmação
window.excluirTarefa = async (id) => {
  const confirmou = confirm('Tem certeza que deseja excluir esta tarefa?');
  if (!confirmou) return; // Se cancelar, mantém a tarefa

  try {
    await apiFetch(`/tarefas/${id}`, { method: 'DELETE' });
    carregarTarefas();
  } catch (err) {
    alert(err.message);
  }
};
