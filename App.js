const API_URL = '/api';
let tarefaEditandoId = null;

async function apiFetch(endpoint, options = {}) {
  const res = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers }
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.erro || 'Erro na requisição');
  return data;
}

function mostrarTelaAuth(tela) {
  document.getElementById('tela-login').hidden = tela !== 'login';
  document.getElementById('tela-cadastro').hidden = tela !== 'cadastro';
}

document.getElementById('link-cadastro')?.addEventListener('click', (e) => {
  e.preventDefault();
  mostrarTelaAuth('cadastro');
});

document.getElementById('link-login')?.addEventListener('click', (e) => {
  e.preventEvent?.();
  e.preventDefault();
  mostrarTelaAuth('login');
});

document.getElementById('form-cadastro')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = document.getElementById('cad-nome').value.trim();
  const email = document.getElementById('cad-email').value.trim().toLowerCase();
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
    mostrarTelaAuth('login');
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('form-login')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const senha = document.getElementById('login-senha').value;

  try {
    await apiFetch('/login', {
      method: 'POST',
      body: JSON.stringify({ email, senha })
    });

    document.getElementById('tela-auth').hidden = true;
    document.getElementById('tela-agenda').hidden = false;
    carregarTarefas();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('btn-sair')?.addEventListener('click', async () => {
  try {
    await apiFetch('/logout', { method: 'POST' });
  } catch (err) {
    alert(err.message);
  }

  tarefaEditandoId = null;
  document.getElementById('tela-agenda').hidden = true;
  document.getElementById('tela-auth').hidden = false;
  document.getElementById('lista-tarefas').innerHTML = '';
  document.getElementById('previa-lembrete').innerHTML = '';
  mostrarTelaAuth('login');
});

async function carregarTarefas() {
  const container = document.getElementById('lista-tarefas');
  try {
    const { tarefas } = await apiFetch('/tarefas');

    if (tarefas.length === 0) {
      container.innerHTML = '<p>Você ainda não tem tarefas cadastradas.</p>';
      return;
    }

    container.innerHTML = tarefas.map(t => {
      const dataFormatada = new Date(`${t.data_entrega}`.slice(0, 10) + 'T00:00:00')
        .toLocaleDateString('pt-BR');
      const descricao = t.descricao
        ? `<p>${escapeHtml(t.descricao)}</p>`
        : '';

      return `
        <article class="cartao-tarefa tarefa-item">
          <h3>${escapeHtml(t.titulo)}</h3>
          <p><strong>${escapeHtml(t.tipo)}</strong> — Entrega: ${dataFormatada}</p>
          ${descricao}
          ${t.lembrete ? '<p class="status-lembrete">🔔 Lembrete ativo</p>' : ''}
          <div>
            <button type="button" onclick='prepararEdicao(${JSON.stringify(t).replaceAll("'", "&#39;")})'>Editar</button>
            <button type="button" onclick="excluirTarefa(${t.id})">Excluir</button>
          </div>
        </article>
      `;
    }).join('');
  } catch (err) {
    alert(err.message);
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

document.getElementById('form-tarefa')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    titulo: document.getElementById('tarefa-titulo').value.trim(),
    tipo: document.getElementById('tarefa-tipo').value,
    data_entrega: document.getElementById('tarefa-data').value,
    descricao: document.getElementById('tarefa-descricao').value.trim(),
    lembrete: document.getElementById('tarefa-lembrete').checked
  };

  if (!payload.titulo || !payload.data_entrega) {
    return alert('Preencha o título e a data de entrega.');
  }

  try {
    const endpoint = tarefaEditandoId ? `/tarefas/${tarefaEditandoId}` : '/tarefas';
    const method = tarefaEditandoId ? 'PUT' : 'POST';

    const res = await apiFetch(endpoint, {
      method,
      body: JSON.stringify(payload)
    });

    const boxPrevia = document.getElementById('previa-lembrete');
    if (res.lembreteInfo) {
      const dataBr = new Date(res.lembreteInfo.data + 'T00:00:00')
        .toLocaleDateString('pt-BR');
      boxPrevia.innerHTML = `
        <div class="aviso-lembrete status-lembrete">
          <strong>Lembrete solicitado</strong>
          <p><strong>Destinatário:</strong> ${escapeHtml(res.lembreteInfo.destinatario)}</p>
          <p><strong>Título:</strong> ${escapeHtml(res.lembreteInfo.titulo)}</p>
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

window.prepararEdicao = (tarefa) => {
  tarefaEditandoId = tarefa.id;
  document.getElementById('tarefa-titulo').value = tarefa.titulo;
  document.getElementById('tarefa-tipo').value = tarefa.tipo;
  document.getElementById('tarefa-data').value = String(tarefa.data_entrega).slice(0, 10);
  document.getElementById('tarefa-descricao').value = tarefa.descricao || '';
  document.getElementById('tarefa-lembrete').checked = Boolean(tarefa.lembrete);
  document.getElementById('nova-tarefa').scrollIntoView({ behavior: 'smooth' });
};

window.excluirTarefa = async (id) => {
  if (!confirm('Tem certeza que deseja excluir esta tarefa?')) return;

  try {
    await apiFetch(`/tarefas/${id}`, { method: 'DELETE' });
    if (tarefaEditandoId === id) {
      tarefaEditandoId = null;
      document.getElementById('form-tarefa').reset();
    }
    carregarTarefas();
  } catch (err) {
    alert(err.message);
  }
};
