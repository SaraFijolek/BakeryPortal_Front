import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

interface AdMediaResponseDto {
    mediaId: number;
    adId: number;
    url: string;
    mediaType?: string;
}

interface AdResponseDto {
    adId: number;
    title: string;
    description?: string;
    price?: number;
    location?: string;
    createdAt: string;
    media?: AdMediaResponseDto[];
}

interface CategoryDto {
    categoryId: number;
    name: string;
}

const API = "https://localhost:7183/api";
const LATEST_ADS_COUNT = 20;

export default function Home() {
    const isLogged = !!localStorage.getItem("token");

    const [categories, setCategories] = useState<CategoryDto[]>([]);

    const [searchText, setSearchText] = useState("");
    const [selectedCategoryId, setSelectedCategoryId] = useState("");
    const [priceMin, setPriceMin] = useState("");
    const [priceMax, setPriceMax] = useState("");
    const [isFiltered, setIsFiltered] = useState(false);

    const [latestAds, setLatestAds] = useState<AdResponseDto[]>([]);
    const [adsLoading, setAdsLoading] = useState(true);
    const [adsError, setAdsError] = useState<string | null>(null);

    const trackRef = useRef<HTMLUListElement>(null);
    const [canPrev, setCanPrev] = useState(false);
    const [canNext, setCanNext] = useState(false);

    const updateArrows = useCallback(() => {
        const el = trackRef.current;
        if (!el) return;
        setCanPrev(el.scrollLeft > 1);
        setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    }, []);

    useEffect(() => {
        trackRef.current?.scrollTo({ left: 0 });
        updateArrows();
        window.addEventListener("resize", updateArrows);
        return () => window.removeEventListener("resize", updateArrows);
    }, [latestAds, adsLoading, updateArrows]);

    const scrollTrack = (direction: 1 | -1) => {
        const el = trackRef.current;
        if (!el) return;
        el.scrollBy({ left: direction * el.clientWidth, behavior: "smooth" });
    };

    const loadAds = (search: string, categoryId: string, minPrice: string, maxPrice: string) => {
        const token = localStorage.getItem("token");
        const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        if (categoryId) params.set("categoryId", categoryId);
        if (minPrice.trim()) params.set("priceMin", minPrice.trim());
        if (maxPrice.trim()) params.set("priceMax", maxPrice.trim());
        const userId = localStorage.getItem("userId");
        if (userId) params.set("userId", userId);
        const query = params.toString();

        setAdsLoading(true);
        setAdsError(null);

        Promise.all([
            fetch(`${API}/Ads${query ? `?${query}` : ""}`, { headers }),
            fetch(`${API}/AdMedia`, { headers }),
        ])
            .then(async ([adsRes, mediaRes]) => {
                if (!adsRes.ok) throw new Error("Nie udało się pobrać ogłoszeń.");
                const adsData: AdResponseDto[] = await adsRes.json();
                const allMedia: AdMediaResponseDto[] = mediaRes.ok ? await mediaRes.json() : [];

                const sorted = [...adsData].sort(
                    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
                );
                const withMedia = sorted.slice(0, LATEST_ADS_COUNT).map((ad) => ({
                    ...ad,
                    media: allMedia.filter((m) => m.adId === ad.adId),
                }));
                setLatestAds(withMedia);
            })
            .catch((err: Error) => {
                setAdsError(err.message ?? "Błąd pobierania ogłoszeń.");
            })
            .finally(() => setAdsLoading(false));
    };

    useEffect(() => {
        fetch(`${API}/Categories`)
            .then((res) => (res.ok ? res.json() : []))
            .then((data: CategoryDto[]) => setCategories(data))
            .catch(() => setCategories([]));

        loadAds("", "", "", "");
    }, []);

    const handleSearch = (e: FormEvent) => {
        e.preventDefault();
        setIsFiltered(!!searchText.trim() || !!selectedCategoryId || !!priceMin.trim() || !!priceMax.trim());
        loadAds(searchText, selectedCategoryId, priceMin, priceMax);
    };

    return (
        <div>
            <header>
                <h1>Platforma ogłoszeń cukierniczych</h1>

                {isLogged ? (
                    <nav>
                        <Link to="/add-ad">Dodaj ogłoszenie</Link> |{" "}
                        <Link to="/profile">Moje konto</Link> |{" "}
                        <button onClick={() => {
                            localStorage.removeItem("token");
                            window.location.reload();
                        }}>
                            Wyloguj
                        </button>
                    </nav>
                ) : (
                    <nav>
                        <Link to="/login">Zaloguj</Link> |{" "}
                        <Link to="/register">Zarejestruj</Link>
                    </nav>
                )}
            </header>

            <section>
                <h2>Wyszukaj ogłoszenia</h2>

                <form onSubmit={handleSearch}>
                    <input
                        placeholder="Szukaj..."
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                    />
                    <select
                        value={selectedCategoryId}
                        onChange={(e) => setSelectedCategoryId(e.target.value)}
                    >
                        <option value="">Kategoria</option>
                        {categories.map((cat) => (
                            <option key={cat.categoryId} value={cat.categoryId}>
                                {cat.name}
                            </option>
                        ))}
                    </select>

                    <input
                        type="number"
                        placeholder="Cena od"
                        min={0}
                        value={priceMin}
                        onChange={(e) => setPriceMin(e.target.value)}
                    />
                    <input
                        type="number"
                        placeholder="Cena do"
                        min={0}
                        value={priceMax}
                        onChange={(e) => setPriceMax(e.target.value)}
                    />

                    <button type="submit">Szukaj</button>
                </form>
            </section>

            <section>
                <h2>{isFiltered ? "Wyniki wyszukiwania" : "Najnowsze ogłoszenia"}</h2>

                {adsLoading ? (
                    <p>Ładowanie ogłoszeń…</p>
                ) : adsError ? (
                    <p>{adsError}</p>
                ) : latestAds.length === 0 ? (
                    <p>{isFiltered ? "Brak ogłoszeń spełniających kryteria." : "Brak ogłoszeń."}</p>
                ) : (
                    <div className="ads-carousel">
                        <button
                            type="button"
                            className="ads-carousel__btn"
                            onClick={() => scrollTrack(-1)}
                            disabled={!canPrev}
                            aria-label="Poprzednie ogłoszenia"
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="m15 18-6-6 6-6" />
                            </svg>
                        </button>

                        <ul className="ads-carousel__track" ref={trackRef} onScroll={updateArrows}>
                            {latestAds.map((ad) => {
                                const firstImage = (ad.media ?? []).find((m) => m.mediaType !== "video");

                                return (
                                    <li key={ad.adId} className="ads-carousel__slide">
                                        <div className="ads-card">
                                            <Link to="/add-ad" className="ads-card__link">
                                                {firstImage ? (
                                                    <img
                                                        src={firstImage.url}
                                                        alt={ad.title}
                                                        className="ads-card__img"
                                                    />
                                                ) : (
                                                    <div className="ads-card__img ads-card__img--empty">
                                                        Brak zdjęcia
                                                    </div>
                                                )}
                                                <div className="ads-card__title">{ad.title}</div>
                                            </Link>
                                            <div className="ads-card__price">
                                                {ad.price != null
                                                    ? `${ad.price.toLocaleString("pl-PL")} zł`
                                                    : "Cena do uzgodnienia"}
                                            </div>
                                            <div className="ads-card__meta">
                                                {ad.location ? `${ad.location} · ` : ""}
                                                {new Date(ad.createdAt).toLocaleDateString("pl-PL")}
                                            </div>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>

                        <button
                            type="button"
                            className="ads-carousel__btn"
                            onClick={() => scrollTrack(1)}
                            disabled={!canNext}
                            aria-label="Następne ogłoszenia"
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="m9 18 6-6-6-6" />
                            </svg>
                        </button>
                    </div>
                )}
            </section>
        </div>
    );
}