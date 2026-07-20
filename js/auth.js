const Auth = (function () {
  const USERS_KEY = 'novanote_users';
  const SESSION_KEY = 'novanote_session';

  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function setSession(user) {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ name: user.name, email: user.email })
    );
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function register({ name, email, password }) {
    if (!name || !email || !password) {
      throw new Error('Заполните все поля');
    }
    if (password.length < 6) {
      throw new Error('Пароль должен быть не короче 6 символов');
    }

    const users = getUsers();
    if (users.some((u) => u.email === email)) {
      throw new Error('Аккаунт с такой почтой уже существует');
    }

    const user = { name, email, password };
    users.push(user);
    saveUsers(users);
    setSession(user);
    return user;
  }

  function login({ email, password }) {
    const users = getUsers();
    const user = users.find((u) => u.email === email && u.password === password);
    if (!user) {
      throw new Error('Неверная почта или пароль');
    }
    setSession(user);
    return user;
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function requireSession() {
    const session = getSession();
    if (!session) {
      window.location.href = 'login.html';
      return null;
    }
    return session;
  }

  return { register, login, logout, getSession, requireSession };
})();
