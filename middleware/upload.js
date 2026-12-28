const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

const MAX_IMAGE_SIZE = 2 * 1024 * 1024;
const uploadsDirectory = path.join(__dirname, '../uploads');

fs.mkdirSync(uploadsDirectory, { recursive: true });

// Filtro de archivos por tipo
const fileFilter = (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Tipo de archivo no permitido. Solo se aceptan JPG, PNG, GIF y WEBP.'), false);
    }
};

// Guardar temporalmente en memoria para poder comprimir/redimensionar antes de escribir el archivo.
const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter: fileFilter
});

const createOutputBuffer = async (inputBuffer, mimeType, metadata, scale, quality) => {
    let pipeline = sharp(inputBuffer, {
        animated: mimeType === 'image/gif',
        limitInputPixels: false
    }).rotate().resize({
        width: Math.max(1, Math.round(metadata.width * scale)),
        height: Math.max(1, Math.round(metadata.height * scale)),
        fit: 'inside',
        withoutEnlargement: true
    });

    switch (mimeType) {
        case 'image/jpeg':
            pipeline = pipeline.jpeg({ quality, mozjpeg: true });
            break;
        case 'image/png':
            pipeline = pipeline.png({ compressionLevel: 9, palette: true, quality });
            break;
        case 'image/webp':
            pipeline = pipeline.webp({ quality });
            break;
        case 'image/gif':
            pipeline = pipeline.gif({});
            break;
    }

    return pipeline.toBuffer();
};

const compressImage = async (file) => {
    if (file.buffer.length <= MAX_IMAGE_SIZE) {
        return file.buffer;
    }

    const metadata = await sharp(file.buffer, {
        animated: file.mimetype === 'image/gif',
        limitInputPixels: false
    }).metadata();

    if (!metadata.width || !metadata.height) {
        throw new Error('No se pudo procesar la imagen.');
    }

    let outputBuffer = file.buffer;
    let scale = 1;

    for (let attempt = 0; attempt < 10 && outputBuffer.length > MAX_IMAGE_SIZE; attempt++) {
        scale *= attempt < 2 ? 0.85 : 0.75;
        const quality = Math.max(45, 82 - (attempt * 7));
        outputBuffer = await createOutputBuffer(file.buffer, file.mimetype, metadata, scale, quality);
    }

    if (outputBuffer.length > MAX_IMAGE_SIZE) {
        throw new Error('La imagen no pudo reducirse a menos de 2 MB.');
    }

    return outputBuffer;
};

const processUploadedImages = async (req, res, next) => {
    const files = req.file ? [req.file] : (req.files || []);
    if (files.length === 0) {
        return next();
    }

    try {
        await Promise.all(files.map(async (file) => {
            const processedBuffer = await compressImage(file);
            const extension = path.extname(file.originalname) || (
                file.mimetype === 'image/jpeg' ? '.jpg'
                    : file.mimetype === 'image/png' ? '.png'
                        : file.mimetype === 'image/gif' ? '.gif'
                            : '.webp'
            );
            const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
            const filename = uniqueSuffix + '-' + path.basename(file.originalname, path.extname(file.originalname)) + extension;
            const destination = path.join(uploadsDirectory, filename);

            await fs.promises.writeFile(destination, processedBuffer);
            file.filename = filename;
            file.path = destination;
            file.size = processedBuffer.length;
            file.buffer = processedBuffer;
        }));

        next();
    } catch (error) {
        next(error);
    }
};

upload.processUploadedImages = processUploadedImages;

module.exports = upload;
