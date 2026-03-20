// API helper for PocketBase
const API = {
    base: window.location.origin,
    token: localStorage.getItem('pb_token') || '',

    headers() {
        const h = { 'Content-Type': 'application/json' };
        if (this.token) h['Authorization'] = 'Bearer ' + this.token;
        return h;
    },

    async login(email, password) {
        const res = await fetch(`${this.base}/api/collections/users/auth-with-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identity: email, password })
        });
        if (!res.ok) throw new Error('Invalid email or password');
        const data = await res.json();
        this.token = data.token;
        localStorage.setItem('pb_token', data.token);
        return data;
    },

    logout() {
        this.token = '';
        localStorage.removeItem('pb_token');
    },

    isLoggedIn() {
        if (!this.token) return false;
        // Check if token is expired
        try {
            const payload = JSON.parse(atob(this.token.split('.')[1]));
            return payload.exp * 1000 > Date.now();
        } catch {
            return false;
        }
    },

    async list(collection, params = {}) {
        const query = new URLSearchParams(params).toString();
        const url = `${this.base}/api/collections/${collection}/records${query ? '?' + query : ''}`;
        const res = await fetch(url, { headers: this.headers() });
        if (!res.ok) throw new Error(`Failed to fetch ${collection}`);
        return res.json();
    },

    async create(collection, data) {
        const res = await fetch(`${this.base}/api/collections/${collection}/records`, {
            method: 'POST',
            headers: this.headers(),
            body: JSON.stringify(data)
        });
        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.message || 'Failed to create record');
        }
        return res.json();
    },

    async update(collection, id, data) {
        const res = await fetch(`${this.base}/api/collections/${collection}/records/${id}`, {
            method: 'PATCH',
            headers: this.headers(),
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error('Failed to update record');
        return res.json();
    },

    async delete(collection, id) {
        const res = await fetch(`${this.base}/api/collections/${collection}/records/${id}`, {
            method: 'DELETE',
            headers: this.headers()
        });
        if (!res.ok) throw new Error('Failed to delete record');
    }
};
