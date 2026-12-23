export interface IApiCredentials {
    banchoClientId: number;
    banchoClientSecret: string;
    morasoomaClientId?: number;
    morasoomaClientSecret?: string;
    /** Morasooma (g0v0-server) website root; the v2 API lives under `/api/v2`. */
    morasoomaApiBase?: string;
    /** Alias for morasoomaClientId used by the cookie-auth fork. */
    morasoomaAppId?: number;
    /** Morasooma account name; signing in this way is what unlocks score endpoints. */
    morasoomaUsername?: string;
    /** Password for {@link morasoomaUsername}. */
    morasoomaPassword?: string;
}
