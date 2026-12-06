/**
 * Compare deux dénominations de classe en tenant compte des alias courants (3GA, 3A, 3ea, 3ème A, etc.)
 * Same rule as the EDT and Devoirs pages.
 */
export function areClassesMatching(targetClass: string, selectedClass: string): boolean {
  if (!targetClass || !selectedClass) return false
  if (selectedClass === 'all' || targetClass === 'all') return true

  const cleanTarget = targetClass.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const cleanSelected = selectedClass.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

  if (cleanTarget === cleanSelected) return true

  // Mots-clés universels (cours pour toute l'école / tout le monde)
  const universal = ['all', 'tous', 'toutes', 'general', 'generale', 'commun', 'commune', 'tout']
  const targetAlnum = cleanTarget.replace(/[^a-z0-9]/g, '')
  const selectedAlnum = cleanSelected.replace(/[^a-z0-9]/g, '')

  if (universal.includes(targetAlnum) || universal.includes(selectedAlnum)) return true
  if (targetAlnum === selectedAlnum) return true

  // Groupe d'alias 3ème Générale A
  const is3A_Target = ['3ga', '3a', '3ea', '3emea', '3eme', 'troisieme'].some(t => targetAlnum.includes(t))
  const is3A_Selected = ['3ga', '3a', '3ea', '3emea', '3eme', 'troisieme'].some(t => selectedAlnum.includes(t))
  if (is3A_Target && is3A_Selected) return true

  // Nettoyage des préfixes "classe", "groupe"
  const strip = (s: string) => s.replace(/^(classe|groupe|niveau)/i, '').replace(/[^a-z0-9]/g, '').trim()
  const sTarget = strip(cleanTarget)
  const sSelected = strip(cleanSelected)
  if (sTarget && sSelected) {
    if (sTarget === sSelected) return true
    if (sTarget.includes(sSelected) || sSelected.includes(sTarget)) return true
  }

  return targetAlnum.includes(selectedAlnum) || selectedAlnum.includes(targetAlnum)
}
