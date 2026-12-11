import { MediaFile } from "core/MediaFile";

export interface IInlineUserResult {
    /** Display name of the server the profile/score was read from. */
    serverName: string;

    nickname: string;

    /** Optional custom title shown in the inline picker (defaults to nickname — serverName). */
    title?: string;

    /** Short stats line shown under the title in the inline result list. */
    description: string;

    /** Message body sent when the result is picked. */
    text: string;

    /** Rendered card image, absent when card generation failed. */
    card?: MediaFile;

    /** Optional URL button attached below the sent inline message (profile or beatmap). */
    urlButton?: { text: string; url: string };

    /** Optional switch_inline_query_current_chat buttons attached below the sent inline message. */
    switchButtons?: Array<{ text: string; query: string }>;
}
