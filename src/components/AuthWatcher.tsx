import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { clearAuthStorage, isTokenExpired } from "../lib/auth";

const CHECK_INTERVAL_MS = 10_000;

export default function AuthWatcher() {
    const navigate = useNavigate();

    useEffect(() => {
        const checkToken = () => {
            const token = localStorage.getItem("token");
            if (token && isTokenExpired(token)) {
                clearAuthStorage();
                navigate("/login");
            }
        };

        checkToken();
        const interval = setInterval(checkToken, CHECK_INTERVAL_MS);
        window.addEventListener("focus", checkToken);

        return () => {
            clearInterval(interval);
            window.removeEventListener("focus", checkToken);
        };
    }, [navigate]);

    return null;
}
