package expo.modules.telechargements

import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

internal class FichierIntrouvableException(chemin: String) : CodedException("Fichier introuvable : $chemin")
internal class EnregistrementImpossibleException : CodedException("Le fichier n'a pas pu être enregistré dans Téléchargements.")
internal class AucuneAppliException : CodedException("Aucune appli de ce téléphone ne sait ouvrir ce fichier.")

// Enregistre un fichier du cache de l'appli dans le dossier « Téléchargements » du téléphone, comme un téléchargement
// du navigateur : il apparaît dans l'appli Fichiers (Mes fichiers, Téléchargements). Android 10 et plus, sans
// autorisation à demander (MediaStore). Sur Android 8 et 9, `disponible` est faux : l'appelant demande un dossier.
class TelechargementsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()

  override fun definition() = ModuleDefinition {
    Name("Telechargements")

    Function("disponible") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    // Rend l'adresse (content://) du fichier enregistré, pour l'ouvrir ensuite.
    AsyncFunction("enregistrer") { fichier: String, nom: String, typeFichier: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) throw EnregistrementImpossibleException()
      val chemin = Uri.parse(fichier).path ?: fichier
      val source = File(chemin)
      if (!source.exists()) throw FichierIntrouvableException(chemin)
      val resolver = context.contentResolver
      val valeurs = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, nom)
        put(MediaStore.Downloads.MIME_TYPE, typeFichier)
        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        put(MediaStore.Downloads.IS_PENDING, 1)
      }
      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, valeurs)
        ?: throw EnregistrementImpossibleException()
      try {
        resolver.openOutputStream(uri)?.use { sortie -> source.inputStream().use { it.copyTo(sortie) } }
          ?: throw EnregistrementImpossibleException()
        resolver.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
      } catch (e: Exception) {
        resolver.delete(uri, null, null)
        throw e
      }
      uri.toString()
    }

    // Ouvre un fichier enregistré dans l'appli de lecture du téléphone (lecteur PDF, Drive…).
    AsyncFunction("ouvrir") { adresse: String, typeFichier: String ->
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(Uri.parse(adresse), typeFichier)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      try {
        val activite = appContext.currentActivity
        if (activite != null) {
          activite.startActivity(intent)
        } else {
          intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
        }
      } catch (e: ActivityNotFoundException) {
        throw AucuneAppliException()
      }
    }
  }
}
