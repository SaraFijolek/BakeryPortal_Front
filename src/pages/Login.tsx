import { useState } from "react";
import { login } from "../api/authService";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";

type TokenPayload = {
    role: string;
};

export default function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const navigate = useNavigate();

    async function handleLogin(e: React.FormEvent) {
        e.preventDefault();

        try {
            const result = await login(email, password);

            if (result.requires2FA) {
                navigate("/login2fa", {
                    state: { email }
                });
                return;
            }

            if (result.access_token) {
                const token = result.access_token;

                localStorage.setItem("token", token);

                if (result.userId) {
                    localStorage.setItem("userId", result.userId);
                }

                const decoded = jwtDecode<TokenPayload>(token);

                if (decoded.role === "Admin") {
                    navigate("/admin");
                } else {
                    navigate("/profile");
                }
            }
        } catch {
            setError("Nieprawidłowy email lub hasło");
        }
    }

    async function handleGoogle(cr: CredentialResponse) {
        try {
            const res = await fetch("https://localhost:7183/api/auth/google", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ idToken: cr.credential }),
            });
            if (!res.ok) throw new Error();

            const result = await res.json();
            localStorage.setItem("token", result.access_token);
            localStorage.setItem("userId", result.userId);

            navigate("/profile");
        } catch {
            setError("Nie udało się zalogować przez Google");
        }
    }

    return (
        <form onSubmit={handleLogin}>
            <h2>Logowanie</h2>

            <input
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
            />

            <input
                type="password"
                placeholder="Hasło"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
            />

            <button type="submit">Zaloguj</button>

            <div style={{ marginTop: "16px" }}>
                <GoogleLogin
                    onSuccess={handleGoogle}
                    onError={() => setError("Błąd logowania Google")}
                />
            </div>

            {error && <p style={{ color: "red" }}>{error}</p>}

            <p>
                <a href="/forgot-password">Zapomniałem hasła</a>
            </p>

        </form>
    );
}