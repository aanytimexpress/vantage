import { sql } from './db'
import { DriveError, getFile, isGoogleDoc, isPublic } from './drive'
import type { Availability } from './software'

// Looks a Drive file up again, stores its latest name, size and date, and records whether
// visitors can download it. Returns the new availability and a message for the admin.
export async function checkVariant(variantId: number, driveFileId: string): Promise<{ availability: Availability; message: string; file?: Awaited<ReturnType<typeof getFile>> }> {
  let availability: Availability = 'error', message = ''
  let file: Awaited<ReturnType<typeof getFile>> | undefined
  try {
    file = await getFile(driveFileId)
    if (file.trashed) { availability = 'missing'; message = 'The file is in the Google Drive trash.' }
    else if (file.isFolder || isGoogleDoc(file.mimeType)) { availability = 'error'; message = 'This is a folder or a Google Docs file, not a downloadable file.' }
    else if (!(await isPublic(driveFileId))) { availability = 'private'; message = 'The file is not shared. In Google Drive set it (or its folder) to “Anyone with the link · Viewer”.' }
    else { availability = 'ok'; message = 'Available.' }
  } catch (error) {
    if (error instanceof DriveError && error.status === 404) { availability = 'missing'; message = error.message }
    else { availability = 'error'; message = error instanceof Error ? error.message : 'Google Drive check failed.' }
  }
  if (file && !file.trashed) {
    await sql()`UPDATE software_variants SET availability = ${availability}, checked_at = now(), drive_name = ${file.name}, mime = ${file.mimeType},
      size = ${file.size}, modified_at = ${file.modifiedTime}, drive_folder_id = ${file.parents[0] ?? ''} WHERE id = ${variantId}`
  } else {
    await sql()`UPDATE software_variants SET availability = ${availability}, checked_at = now() WHERE id = ${variantId}`
  }
  return { availability, message, file }
}
