import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import UserModerations from '../pages/Usermoderations'


// Mock useNavigate
const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
    const actual = await vi.importActual('react-router-dom')
    return {
        ...actual,
        useNavigate: () => mockNavigate,
    }
})

function renderComponent() {
    render(
        <MemoryRouter>
            <UserModerations />
        </MemoryRouter>
    )
}

const mockModerations = [
    {
        moderationId: 1,
        userId: 'user-1',
        adminId: 'admin-1',
        action: 'Ban',
        reason: 'Naruszenie regulaminu',
        durationHours: 24,
        createdAt: '2026-01-01T00:00:00Z',
        expiresAt: '2026-01-02T00:00:00Z',
        isActive: true,
        user: { userId: 'user-1', username: 'Jan Kowalski', email: 'jan@test.com' },
        admin: { adminId: 'admin-1', username: 'Admin Nowak', email: 'admin@test.com' },
    },
]

// Helper: ustawia fetch tak, by zwracał dane dla listy/active/user oraz obsługiwał POST/PUT/DELETE
function mockSuccessfulFetch(list = mockModerations) {
    global.fetch = vi.fn((url: string, options?: any) => {
        if (url.includes('/UserModerations/active')) {
            return Promise.resolve({
                ok: true,
                json: () => Promise.resolve(list.filter((m) => m.isActive)),
            } as Response)
        }
        if (url.includes('/UserModerations/user/')) {
            return Promise.resolve({
                ok: true,
                json: () => Promise.resolve(list),
            } as Response)
        }
        if (url.includes('/UserModerations/list')) {
            return Promise.resolve({
                ok: true,
                json: () => Promise.resolve(list),
            } as Response)
        }
        return Promise.resolve({ ok: false, json: () => Promise.resolve(null) } as Response)
    }) as any
}

describe('UserModerations', () => {
    beforeEach(() => {
        localStorage.clear()
        vi.clearAllMocks()
        // domyślnie zalogowany administrator
        localStorage.setItem('token', 'fake-token')
        localStorage.setItem('role', 'Admin')
        global.window.alert = vi.fn()
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('przekierowuje do /login, gdy brak tokenu', () => {
        localStorage.clear()
        mockSuccessfulFetch()

        renderComponent()

        expect(mockNavigate).toHaveBeenCalledWith('/login')
    })

    it('pokazuje stan ładowania na starcie', () => {
        mockSuccessfulFetch()

        renderComponent()

        expect(screen.getByText('Ładowanie moderacji…')).toBeInTheDocument()
    })

    it('pokazuje błąd, gdy pobranie listy się nie powiedzie', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({ ok: false, json: () => Promise.resolve(null) } as Response)
        ) as any

        renderComponent()

        expect(
            await screen.findByText('Nie udało się pobrać listy moderacji.')
        ).toBeInTheDocument()
        expect(screen.getByText('Wróć do strony głównej')).toBeInTheDocument()
    })

    it('renderuje listę moderacji po pobraniu danych', async () => {
        mockSuccessfulFetch()

        renderComponent()

        expect(await screen.findByText('Blokada')).toBeInTheDocument()
        expect(screen.getByText('Naruszenie regulaminu')).toBeInTheDocument()
        expect(screen.getByText(/Jan Kowalski/)).toBeInTheDocument()
        expect(screen.getByText(/Admin Nowak/)).toBeInTheDocument()
        expect(screen.getByText('24 godz.')).toBeInTheDocument()
    })

    it('pokazuje komunikat o braku wpisów, gdy lista jest pusta', async () => {
        mockSuccessfulFetch([])

        renderComponent()

        expect(await screen.findByText('Brak wpisów moderacji do wyświetlenia.')).toBeInTheDocument()
    })

    it('nie pokazuje akcji administracyjnych zwykłemu użytkownikowi', async () => {
        localStorage.setItem('role', 'User')
        mockSuccessfulFetch()

        renderComponent()
        await screen.findByText('Blokada')

        expect(screen.queryByRole('button', { name: '+ Nowa moderacja' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Edytuj' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Usuń/ })).not.toBeInTheDocument()
    })

    it('otwiera formularz dodawania po kliknięciu "+ Nowa moderacja"', async () => {
        mockSuccessfulFetch([])

        renderComponent()
        await screen.findByText('Brak wpisów moderacji do wyświetlenia.')

        fireEvent.click(screen.getByRole('button', { name: '+ Nowa moderacja' }))

        expect(screen.getByText('Nowy wpis moderacji', { selector: 'h2' })).toBeInTheDocument()
        expect(screen.getByLabelText('ID użytkownika')).toBeInTheDocument()
    })

    it('przycisk "Utwórz wpis" jest wyłączony, gdy brak wymaganych pól', async () => {
        mockSuccessfulFetch([])

        renderComponent()
        await screen.findByText('Brak wpisów moderacji do wyświetlenia.')
        fireEvent.click(screen.getByRole('button', { name: '+ Nowa moderacja' }))

        const submitButton = screen.getByRole('button', { name: 'Utwórz wpis' })
        expect(submitButton).toBeDisabled()
    })

    it('zamyka formularz po kliknięciu Anuluj', async () => {
        mockSuccessfulFetch([])

        renderComponent()
        await screen.findByText('Brak wpisów moderacji do wyświetlenia.')
        fireEvent.click(screen.getByRole('button', { name: '+ Nowa moderacja' }))

        expect(screen.getByLabelText('ID użytkownika')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Anuluj' }))

        expect(screen.queryByLabelText('ID użytkownika')).not.toBeInTheDocument()
    })

    it('zapisuje nowy wpis moderacji po wypełnieniu formularza', async () => {
        mockSuccessfulFetch([])

        const createdModeration = {
            moderationId: 99,
            userId: 'user-2',
            adminId: 'admin-1',
            action: 'Warning',
            createdAt: '2026-01-01T00:00:00Z',
            isActive: true,
        }

        global.fetch = vi.fn((url: string, options?: any) => {
            if (url.includes('/UserModerations') && options?.method === 'POST') {
                return Promise.resolve({ ok: true, json: () => Promise.resolve(createdModeration) } as Response)
            }
            if (url.includes('/UserModerations/list')) {
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response)
            }
            return Promise.resolve({ ok: false, json: () => Promise.resolve(null) } as Response)
        }) as any

        renderComponent()
        await screen.findByText('Brak wpisów moderacji do wyświetlenia.')

        fireEvent.click(screen.getByRole('button', { name: '+ Nowa moderacja' }))

        fireEvent.change(screen.getByLabelText('ID użytkownika'), { target: { value: 'user-2' } })
        fireEvent.change(screen.getByLabelText('ID administratora'), { target: { value: 'admin-1' } })

        fireEvent.click(screen.getByRole('button', { name: 'Utwórz wpis' }))

        expect(await screen.findByText('Zapisano zmiany!')).toBeInTheDocument()
        expect(screen.queryByLabelText('ID użytkownika')).not.toBeInTheDocument()
    })

    it('pokazuje błąd, gdy zapis wpisu się nie powiedzie', async () => {
        mockSuccessfulFetch([])

        global.fetch = vi.fn((url: string, options?: any) => {
            if (url.includes('/UserModerations') && options?.method === 'POST') {
                return Promise.resolve({
                    ok: false,
                    status: 400,
                    json: () => Promise.resolve({ message: 'Błąd walidacji' }),
                } as Response)
            }
            if (url.includes('/UserModerations/list')) {
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response)
            }
            return Promise.resolve({ ok: false, json: () => Promise.resolve(null) } as Response)
        }) as any

        renderComponent()
        await screen.findByText('Brak wpisów moderacji do wyświetlenia.')

        fireEvent.click(screen.getByRole('button', { name: '+ Nowa moderacja' }))
        fireEvent.change(screen.getByLabelText('ID użytkownika'), { target: { value: 'user-2' } })
        fireEvent.change(screen.getByLabelText('ID administratora'), { target: { value: 'admin-1' } })
        fireEvent.click(screen.getByRole('button', { name: 'Utwórz wpis' }))

        expect(await screen.findByText('Błąd walidacji')).toBeInTheDocument()
    })

    it('otwiera formularz edycji z wypełnionymi danymi', async () => {
        mockSuccessfulFetch()

        renderComponent()
        await screen.findByText('Blokada')

        fireEvent.click(screen.getByRole('button', { name: 'Edytuj' }))

        expect(screen.getByText('Edytuj wpis moderacji', { selector: 'h2' })).toBeInTheDocument()
        expect((screen.getByLabelText('ID użytkownika') as HTMLInputElement).value).toBe('user-1')
        expect((screen.getByLabelText('ID administratora') as HTMLInputElement).value).toBe('admin-1')
        expect((screen.getByLabelText('Powód') as HTMLTextAreaElement).value).toBe('Naruszenie regulaminu')
    })

    it('usuwa wpis po potwierdzeniu w modalu', async () => {
        mockSuccessfulFetch()

        global.fetch = vi.fn((url: string, options?: any) => {
            if (url.includes('/UserModerations/1') && options?.method === 'DELETE') {
                return Promise.resolve({ ok: true } as Response)
            }
            if (url.includes('/UserModerations/list')) {
                return Promise.resolve({ ok: true, json: () => Promise.resolve(mockModerations) } as Response)
            }
            return Promise.resolve({ ok: false, json: () => Promise.resolve(null) } as Response)
        }) as any

        renderComponent()
        await screen.findByText('Blokada')

        fireEvent.click(screen.getByRole('button', { name: /Usuń/ }))

        expect(screen.getByText('Usuń wpis moderacji', { selector: 'h2' })).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Tak, usuń' }))

        await waitFor(() => {
            expect(screen.queryByText('Blokada')).not.toBeInTheDocument()
        })
    })

    it('nie usuwa wpisu, gdy użytkownik anuluje w modalu', async () => {
        mockSuccessfulFetch()

        renderComponent()
        await screen.findByText('Blokada')

        fireEvent.click(screen.getByRole('button', { name: /Usuń/ }))
        fireEvent.click(screen.getByRole('button', { name: 'Nie, anuluj' }))

        expect(screen.queryByText('Usuń wpis moderacji', { selector: 'h2' })).not.toBeInTheDocument()
        expect(screen.getByText('Blokada')).toBeInTheDocument()
    })

    it('pokazuje alert, gdy usuwanie wpisu się nie powiedzie', async () => {
        mockSuccessfulFetch()

        global.fetch = vi.fn((url: string, options?: any) => {
            if (url.includes('/UserModerations/1') && options?.method === 'DELETE') {
                return Promise.resolve({ ok: false } as Response)
            }
            if (url.includes('/UserModerations/list')) {
                return Promise.resolve({ ok: true, json: () => Promise.resolve(mockModerations) } as Response)
            }
            return Promise.resolve({ ok: false, json: () => Promise.resolve(null) } as Response)
        }) as any

        renderComponent()
        await screen.findByText('Blokada')

        fireEvent.click(screen.getByRole('button', { name: /Usuń/ }))
        fireEvent.click(screen.getByRole('button', { name: 'Tak, usuń' }))

        await waitFor(() => {
            expect(global.window.alert).toHaveBeenCalledWith('Nie udało się usunąć wpisu moderacji.')
        })
    })

    it('pobiera tylko aktywne wpisy po kliknięciu "Tylko aktywne"', async () => {
        mockSuccessfulFetch()

        renderComponent()
        await screen.findByText('Blokada')

        fireEvent.click(screen.getByRole('button', { name: 'Tylko aktywne' }))

        await waitFor(() => {
            expect(global.fetch).toHaveBeenLastCalledWith(
                expect.stringContaining('/UserModerations/active'),
                expect.anything()
            )
        })
    })

    it('wyszukuje wpisy po ID użytkownika', async () => {
        mockSuccessfulFetch()

        renderComponent()
        await screen.findByText('Blokada')

        fireEvent.change(screen.getByPlaceholderText('Filtruj po ID użytkownika…'), {
            target: { value: 'user-1' },
        })
        fireEvent.click(screen.getByRole('button', { name: 'Szukaj' }))

        await waitFor(() => {
            expect(global.fetch).toHaveBeenLastCalledWith(
                expect.stringContaining('/UserModerations/user/user-1'),
                expect.anything()
            )
        })
    })
})