import { jwtDecode } from "jwt-decode";

interface TokenPayload {
    exp?: number;
}

export function isTokenExpired(token: string): boolean {
    try {
        const { exp } = jwtDecode<TokenPayload>(token);
        if (!exp) return false;
        return Date.now() >= exp * 1000;
    } catch {
        return true;
    }
}

export function clearAuthStorage() {
    localStorage.removeItem("token");
    localStorage.removeItem("userId");
    localStorage.removeItem("role");
}
