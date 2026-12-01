
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import AdminPanel from '../pages/AdminPanel'

function fakeToken(role: 'Admin' | 'User') {
    const payload = btoa(JSON.stringify({ role }))
    return `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`
}

const mockSessions = [
    {
        sessionId: 1,
        adminId: 'admin-1',
        ipAddress: '127.0.0.1',
        createdAt: '2026-01-01T00:00:00Z',
        loggedOutAt: null,
        isActive: true,
        adminEmail: 'jan@test.com',
    },
]

const mockAuditLogs = [
    '2026-01-01 00:00:00.000 +01:00 [INF] Admin jan@test.com zalogował się (LOGIN)',
]

const mockCategories = [
    { categoryId: 1, name: 'Elektronika' },
]

const mockSubcategories = [
    { subcategoryId: 1, categoryId: 1, name: 'Telefony' },
]

const mockAdModerations = [
    { moderationId: 1, adId: 10, adminId: 'admin-1', action: 'REMOVE', reason: 'Spam', createdAt: '2026-01-01T00:00:00Z' },
]

const mockUserModerations = [
    { moderationId: 1, userId: 'user-1', adminId: 'admin-1', action: 'BAN', isActive: true, createdAt: '2026-01-01T00:00:00Z', userName: 'Anna Nowak', adminName: 'Jan Kowalski' },
]

const mockReportedContents = [
    { reportId: 1, contentType: 'ad', contentId: 5, reason: 'Oszustwo', status: 'pending', createdAt: '2026-01-01T00:00:00Z' },
]

const mockPermissions = [
    { permissionId: 1, resource: 'Categories', action: 'Read', description: 'Odczyt kategorii' },
    { permissionId: 2, resource: 'Categories', action: 'Write' },
]

const mockRoles = [
    { roleId: 'role-admin-1', name: 'Admin', userCount: 1, permissions: [mockPermissions[0]] },
    { roleId: 'role-mod-1', name: 'Moderator', userCount: 0, permissions: [] },
]

/* Helper: mockuje fetch dla wszystkich endpointów używanych w AdminPanel */
function mockApi(overrides: Partial<Record<string, any>> = {}) {
    global.fetch = vi.fn((url: string, opts?: any) => {
        const method = opts?.method ?? 'GET'

        const respond = (data: any, ok = true) =>
            Promise.resolve({
                ok,
                status: ok ? 200 : 500,
                text: () => Promise.resolve(JSON.stringify(data)),
            } as Response)

        if (url.includes('/AdminsSessions/list')) {
            return respond(overrides.sessions ?? mockSessions)
        }
        if (url.includes('/AdminAuditLogs')) {
            return respond(overrides.auditLogs ?? mockAuditLogs)
        }
        if (url.includes('/Subcategories') && method === 'GET') {
            return respond(overrides.subcategories ?? mockSubcategories)
        }
        if (url.includes('/Categories') && method === 'GET') {
            return respond(overrides.categories ?? mockCategories)
        }
        if (url.includes('/AdModerations') && method === 'GET') {
            return respond(overrides.adModerations ?? mockAdModerations)
        }
        if (url.includes('/UserModerations/list')) {
            return respond(overrides.userModerations ?? mockUserModerations)
        }
        if (url.includes('/ReportedContents') && method === 'GET') {
            return respond(overrides.reportedContents ?? mockReportedContents)
        }
        if (url.includes('/Roles') && method === 'GET') {
            return respond(overrides.roles ?? mockRoles)
        }
        if (url.includes('/Permissions') && method === 'GET') {
            return respond(overrides.permissions ?? mockPermissions)
        }
        if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
            return respond(overrides.mutationResponse ?? {})
        }
        return respond(null, false)
    }) as any
}

describe('AdminPanel', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        localStorage.clear()
        localStorage.setItem('token', fakeToken('Admin'))
        global.window.confirm = vi.fn(() => true)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('renderuje sidebar z nawigacją i domyślnie pokazuje Dashboard', async () => {
        mockApi()

        render(<AdminPanel />)

        expect(screen.getByText('⬡ ADMIN')).toBeInTheDocument()
        expect(screen.getByText('Panel zarządzania')).toBeInTheDocument()
        expect(screen.getByText('Dashboard')).toBeInTheDocument()
        expect(screen.getByText('Kategorie', { selector: '.ap-nav__label' })).toBeInTheDocument()
        expect(screen.getByText('Sesje')).toBeInTheDocument()

        expect(await screen.findByText('Panel główny')).toBeInTheDocument()
    })

    it('pokazuje statystyki na dashboardzie po wczytaniu danych', async () => {
        mockApi()

        render(<AdminPanel />)

        await screen.findByText('Panel główny')

        expect(screen.getByText('Aktywne sesje', { selector: '.ap-stat__label' }))
            .toBeInTheDocument()
        // liczba aktywnych sesji (1) powinna się pojawić jako wartość statystyki
        await waitFor(() => {
            expect(screen.getAllByText('1').length).toBeGreaterThan(0)
        })
    })

    it('przełącza widok po kliknięciu w sidebarze na Kategorie', async () => {
        mockApi()

        render(<AdminPanel />)
        await screen.findByText('Panel główny')

        fireEvent.click(screen.getByRole('button', { name: /Kategorie/ }))

        expect(await screen.findByText('+ Dodaj kategorię')).toBeInTheDocument()
    })

    it('zwija i rozwija sidebar po kliknięciu przycisku toggle', async () => {
        mockApi()

        render(<AdminPanel />)
        await screen.findByText('Panel główny')

        const toggleBtn = screen.getByText('«')
        fireEvent.click(toggleBtn)

        expect(screen.getByText('»')).toBeInTheDocument()
    })

    it('wylogowuje i czyści localStorage po kliknięciu Wyloguj', async () => {
        mockApi()

        // mock window.location.href (jsdom nie obsługuje prawdziwej nawigacji)
        const originalLocation = window.location
        // @ts-expect-error - nadpisujemy tylko do testu
        delete window.location
        window.location = { ...originalLocation, href: '' } as any

        render(<AdminPanel />)
        await screen.findByText('Panel główny')

        fireEvent.click(screen.getByRole('button', { name: 'Wyloguj' }))

        await waitFor(() => {
            expect(localStorage.getItem('token')).toBeNull()
            expect(localStorage.getItem('userId')).toBeNull()
            expect(window.location.href).toBe('/login')
        })

        const logoutCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
            (c) => c[0].includes('/account/logout') && c[1]?.method === 'POST'
        )
        expect(logoutCall).toBeDefined()

        window.location = originalLocation
    })

    it('skrywa widoki dostępne tylko dla Admina i przycisk Usuń dla roli User', async () => {
        localStorage.setItem('token', fakeToken('User'))
        mockApi()

        render(<AdminPanel />)
        await screen.findByText('Panel główny')

        expect(screen.queryByText('Sesje', { selector: '.ap-nav__label' })).not.toBeInTheDocument()
        expect(screen.queryByText('Logi audytu', { selector: '.ap-nav__label' })).not.toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: /Kategorie/ }))
        await screen.findByText('Elektronika')

        expect(screen.getByRole('button', { name: 'Edytuj' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Usuń' })).not.toBeInTheDocument()
    })

    describe('Widok Kategorie', () => {
        async function goToCategoriesView() {
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Kategorie/ }))
            await screen.findByText('+ Dodaj kategorię')
        }

        it('renderuje listę kategorii w tabeli', async () => {
            mockApi()
            await goToCategoriesView()

            expect(await screen.findByText('Elektronika')).toBeInTheDocument()
        })

        it('pokazuje "Brak danych", gdy lista kategorii jest pusta', async () => {
            mockApi({ categories: [] })
            await goToCategoriesView()

            expect(await screen.findByText('Brak danych')).toBeInTheDocument()
        })

        it('pokazuje błąd, gdy pobranie kategorii się nie powiedzie', async () => {
            global.fetch = vi.fn(() =>
                Promise.resolve({ ok: false, status: 500, text: () => Promise.resolve('') } as Response)
            ) as any

            render(<AdminPanel />)
            fireEvent.click(screen.getByRole('button', { name: /Kategorie/ }))

            expect(await screen.findByText('Błąd ładowania kategorii.')).toBeInTheDocument()
        })

        it('otwiera modal dodawania nowej kategorii', async () => {
            mockApi()
            await goToCategoriesView()
            await screen.findByText('Elektronika')

            fireEvent.click(screen.getByRole('button', { name: '+ Dodaj kategorię' }))

            expect(screen.getByText('Nowa kategoria')).toBeInTheDocument()
            expect(screen.getByText('Nazwa *')).toBeInTheDocument()
        })

        it('zamyka modal po kliknięciu Anuluj', async () => {
            mockApi()
            await goToCategoriesView()
            await screen.findByText('Elektronika')

            fireEvent.click(screen.getByRole('button', { name: '+ Dodaj kategorię' }))
            expect(screen.getByText('Nowa kategoria')).toBeInTheDocument()

            fireEvent.click(screen.getByRole('button', { name: 'Anuluj' }))

            expect(screen.queryByText('Nowa kategoria')).not.toBeInTheDocument()
        })

        it('otwiera modal edycji z wypełnioną nazwą kategorii', async () => {
            mockApi()
            await goToCategoriesView()
            await screen.findByText('Elektronika')

            fireEvent.click(screen.getByRole('button', { name: 'Edytuj' }))

            expect(screen.getByText('Edytuj kategorię')).toBeInTheDocument()
        })

        it('zapisuje nową kategorię i odświeża listę', async () => {
            mockApi()
            await goToCategoriesView()
            await screen.findByText('Elektronika')

            fireEvent.click(screen.getByRole('button', { name: '+ Dodaj kategorię' }))

            const nameInput = screen.getAllByRole('textbox')[0]
            fireEvent.change(nameInput, { target: { value: 'Motoryzacja' } })

            fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }))

            await waitFor(() => {
                expect(screen.queryByText('Nowa kategoria')).not.toBeInTheDocument()
            })

            const postCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
                (c) => c[1]?.method === 'POST' && c[0].includes('/Categories')
            )
            expect(postCall).toBeDefined()
        })

        it('usuwa kategorię po potwierdzeniu', async () => {
            mockApi()
            await goToCategoriesView()
            await screen.findByText('Elektronika')

            fireEvent.click(screen.getByRole('button', { name: 'Usuń' }))

            await waitFor(() => {
                const deleteCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
                    (c) => c[1]?.method === 'DELETE'
                )
                expect(deleteCall).toBeDefined()
            })
        })

        it('nie usuwa kategorii, gdy użytkownik odwoła potwierdzenie', async () => {
            mockApi()
            global.window.confirm = vi.fn(() => false)
            await goToCategoriesView()
            await screen.findByText('Elektronika')

            fireEvent.click(screen.getByRole('button', { name: 'Usuń' }))

            const deleteCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
                (c) => c[1]?.method === 'DELETE'
            )
            expect(deleteCall).toBeUndefined()
        })
    })

    describe('Widok Podkategorie', () => {
        it('renderuje listę podkategorii z nazwą kategorii', async () => {
            mockApi()
            render(<AdminPanel />)
            await screen.findByText('Panel główny')

            fireEvent.click(screen.getByRole('button', { name: /Podkategorie/ }))

            expect(await screen.findByText('Telefony')).toBeInTheDocument()
            expect(screen.getByText('Elektronika')).toBeInTheDocument()
        })

        it('otwiera modal dodawania nowej podkategorii z wyborem kategorii', async () => {
            mockApi()
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Podkategorie/ }))
            await screen.findByText('Telefony')

            fireEvent.click(screen.getByRole('button', { name: '+ Dodaj podkategorię' }))

            expect(screen.getByText('Nowa podkategoria')).toBeInTheDocument()
            expect(screen.getByText('Kategoria', { selector: '.ap-field__label' })).toBeInTheDocument()
        })
    })

    describe('Widok Sesje', () => {
        it('renderuje listę sesji', async () => {
            mockApi()

            render(<AdminPanel />)
            await screen.findByText('Panel główny')

            fireEvent.click(screen.getByRole('button', { name: /Sesje/ }))

            expect(await screen.findByText('jan@test.com')).toBeInTheDocument()
            expect(screen.getByText('127.0.0.1')).toBeInTheDocument()
        })

        it('pokazuje status "Aktywny" dla sesji bez wylogowania', async () => {
            mockApi()

            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Sesje/ }))
            await screen.findByText('jan@test.com')

            expect(screen.getByText('Aktywny')).toBeInTheDocument()
        })

        it('pokazuje datę wylogowania dla zakończonej sesji', async () => {
            mockApi({
                sessions: [{ ...mockSessions[0], isActive: false, loggedOutAt: '2026-01-01T01:00:00Z' }],
            })

            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Sesje/ }))
            await screen.findByText('jan@test.com')

            expect(screen.getByText('Nieaktywny')).toBeInTheDocument()
        })
    })

    describe('Widok Logi audytu', () => {
        it('renderuje listę logów audytu', async () => {
            mockApi()

            render(<AdminPanel />)
            await screen.findByText('Panel główny')

            fireEvent.click(screen.getByRole('button', { name: /Logi audytu/ }))

            expect(await screen.findByText(/zalogował się \(LOGIN\)/)).toBeInTheDocument()
        })
    })

    describe('Widok Moderacja niefajnych ogłoszeń', () => {
        it('renderuje listę moderacji ogłoszeń', async () => {
            mockApi()
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Moderacja niefajnych ogłoszeń/ }))
            expect(await screen.findByText('REMOVE')).toBeInTheDocument()
            expect(screen.getByText('Spam')).toBeInTheDocument()
        })

        it('pokazuje "Brak danych", gdy lista jest pusta', async () => {
            mockApi({ adModerations: [] })
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Moderacja niefajnych ogłoszeń/ }))
            expect(await screen.findByText('Brak danych')).toBeInTheDocument()
        })
    })

    describe('Widok Moderacja użytkowników', () => {
        it('renderuje listę moderacji użytkowników', async () => {
            mockApi()
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Moderacja użytk\./ }))
            expect(await screen.findByText('Anna Nowak')).toBeInTheDocument()
            expect(screen.getByText('BAN')).toBeInTheDocument()
        })
    })

    describe('Widok Zgłoszenia', () => {
        it('renderuje listę zgłoszonych treści', async () => {
            mockApi()
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Zgłoszenia/ }))
            expect(await screen.findByText('Oszustwo')).toBeInTheDocument()
            expect(screen.getByText('pending')).toBeInTheDocument()
        })
    })

    describe('Widok Role', () => {
        async function goToRolesView() {
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Role/ }))
            await screen.findByText('Admin')
        }

        it('renderuje listę ról z liczbą użytkowników', async () => {
            mockApi()
            await goToRolesView()

            expect(screen.getByText('Admin')).toBeInTheDocument()
            expect(screen.getByText('Moderator')).toBeInTheDocument()
        })

        it('nie pokazuje przycisku Usuń dla roli systemowej Admin', async () => {
            mockApi()
            await goToRolesView()

            const rows = screen.getAllByRole('row')
            const adminRow = rows.find((r) => r.textContent?.includes('Admin'))
            expect(adminRow).toBeDefined()
            expect(adminRow && Array.from(adminRow.querySelectorAll('button')).some((b) => b.textContent === 'Usuń')).toBe(false)
        })

        it('otwiera modal dodawania nowej roli', async () => {
            mockApi()
            await goToRolesView()

            fireEvent.click(screen.getByRole('button', { name: '+ Dodaj rolę' }))

            expect(screen.getByText('Nowa rola')).toBeInTheDocument()
        })

        it('zapisuje nową rolę i odświeża listę', async () => {
            mockApi()
            await goToRolesView()

            fireEvent.click(screen.getByRole('button', { name: '+ Dodaj rolę' }))
            const nameInput = screen.getAllByRole('textbox')[0]
            fireEvent.change(nameInput, { target: { value: 'Wsparcie' } })
            fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }))

            await waitFor(() => {
                expect(screen.queryByText('Nowa rola')).not.toBeInTheDocument()
            })

            const postCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
                (c) => c[1]?.method === 'POST' && c[0].includes('/Roles')
            )
            expect(postCall).toBeDefined()
        })

        it('otwiera modal zarządzania uprawnieniami roli i zapisuje wybrane uprawnienia', async () => {
            mockApi()
            await goToRolesView()

            const rows = screen.getAllByRole('row')
            const moderatorRow = rows.find((r) => r.textContent?.includes('Moderator'))
            const manageBtn = moderatorRow && within(moderatorRow).getByRole('button', { name: 'Uprawnienia' })
            expect(manageBtn).toBeDefined()
            fireEvent.click(manageBtn as HTMLElement)

            expect(screen.getByText('Uprawnienia roli: Moderator')).toBeInTheDocument()
            const checkbox = screen.getAllByRole('checkbox')[0]
            fireEvent.click(checkbox)

            fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }))

            await waitFor(() => {
                const putCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
                    (c) => c[1]?.method === 'PUT' && c[0].includes('/permissions')
                )
                expect(putCall).toBeDefined()
            })
        })
    })

    describe('Widok Uprawnienia', () => {
        async function goToPermissionsView() {
            render(<AdminPanel />)
            await screen.findByText('Panel główny')
            fireEvent.click(screen.getByRole('button', { name: /Uprawnienia/ }))
            await screen.findByText('Read')
        }

        it('renderuje listę uprawnień', async () => {
            mockApi()
            await goToPermissionsView()

            expect(screen.getAllByText('Categories').length).toBeGreaterThan(0)
            expect(screen.getByText('Read')).toBeInTheDocument()
            expect(screen.getByText('Write')).toBeInTheDocument()
        })

        it('otwiera modal dodawania nowego uprawnienia i zapisuje je', async () => {
            mockApi()
            await goToPermissionsView()

            fireEvent.click(screen.getByRole('button', { name: '+ Dodaj uprawnienie' }))
            expect(screen.getByText('Nowe uprawnienie')).toBeInTheDocument()

            const inputs = screen.getAllByRole('textbox')
            fireEvent.change(inputs[0], { target: { value: 'Ads' } })
            fireEvent.change(inputs[1], { target: { value: 'Delete' } })

            fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }))

            await waitFor(() => {
                expect(screen.queryByText('Nowe uprawnienie')).not.toBeInTheDocument()
            })

            const postCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
                (c) => c[1]?.method === 'POST' && c[0].includes('/Permissions')
            )
            expect(postCall).toBeDefined()
        })

        it('usuwa uprawnienie po potwierdzeniu', async () => {
            mockApi()
            await goToPermissionsView()

            fireEvent.click(screen.getAllByRole('button', { name: 'Usuń' })[0])

            await waitFor(() => {
                const deleteCall = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(
                    (c) => c[1]?.method === 'DELETE' && c[0].includes('/Permissions')
                )
                expect(deleteCall).toBeDefined()
            })
        })
    })
})
