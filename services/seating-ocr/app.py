import json
import os
from pathlib import Path

os.environ.setdefault('PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK', 'True')
os.environ.setdefault('PADDLE_PDX_MODEL_SOURCE', 'huggingface')

# Import before torch so the ZeroGPU runtime can install its CUDA hooks.
import spaces
import gradio as gr
import numpy as np
from PIL import Image, ImageOps
import pypdfium2 as pdfium
import torch
from paddleocr import PaddleOCRVL

Image.MAX_IMAGE_PIXELS = 25_000_000

# ZeroGPU records model placement during startup and attaches the GPU for calls.
pipeline = PaddleOCRVL(
    pipeline_version='v1.6',
    engine='transformers',
    device='gpu:0',
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_chart_recognition=False,
    use_queues=False,
)


def pages_from_file(filename):
    source = Path(filename)
    if source.stat().st_size > 15 * 1024 * 1024:
        raise gr.Error('Each notice file must be 15 MB or smaller.')
    with source.open('rb') as stream:
        is_pdf = stream.read(5) == b'%PDF-'
    if is_pdf:
        with pdfium.PdfDocument(source) as document:
            if not 1 <= len(document) <= 16:
                raise gr.Error('Import one to sixteen pages per file.')
            for index in range(len(document)):
                page = document[index]
                width, height = page.get_size()
                bitmap = page.render(scale=min(3, 2200 / max(width, height)))
                try:
                    yield bitmap.to_pil().convert('RGB')
                finally:
                    bitmap.close()
                    page.close()
    else:
        with Image.open(source) as image:
            if image.format not in ('JPEG', 'PNG', 'WEBP'):
                raise gr.Error('Choose a JPG, PNG, WebP, or PDF notice.')
            yield ImageOps.exif_transpose(image).convert('RGB')


@spaces.GPU(duration=120)
def parse_notice(filename: str):
    if not filename:
        raise gr.Error('Choose a notice file.')
    pages = []
    try:
        with torch.inference_mode():
            for image in pages_from_file(filename):
                try:
                    [result] = list(pipeline.predict(np.asarray(image)[:, :, ::-1].copy(), use_queues=False))
                    parsed = result.json['res']
                    # Return extracted content only. File locations and image URLs stay private.
                    blocks = [{
                        'block_label': block['block_label'],
                        'block_content': block['block_content'],
                    } for block in parsed['parsing_res_list']]
                    pages.append({'prunedResult': {'parsing_res_list': blocks}})
                finally:
                    image.close()
    except gr.Error:
        raise
    except Exception as error:
        print('Notice extraction failed', type(error).__name__, flush=True)
        raise gr.Error('The notice could not be read. Try a clearer photo or a smaller PDF.') from None
    finally:
        # Gradio also expires abandoned uploads through delete_cache.
        Path(filename).unlink(missing_ok=True)
    result = {'result': {'layoutParsingResults': pages}}
    if len(json.dumps(result).encode()) > 1_800_000:
        raise gr.Error('The extracted notice is too large. Upload fewer pages.')
    return result


with gr.Blocks(analytics_enabled=False, delete_cache=(60, 600)) as demo:
    gr.Markdown('# BunkMate seating notice reader')
    notice = gr.File(label='Seating notice', file_types=['.jpg', '.jpeg', '.png', '.webp', '.pdf'], type='filepath')
    read = gr.Button('Read notice', variant='primary')
    result = gr.JSON(label='Extracted table')
    read.click(parse_notice, notice, result, api_name='parse_notice', concurrency_limit=1)

demo.queue(max_size=8, default_concurrency_limit=1)
if __name__ == '__main__':
    demo.launch(max_file_size='15mb', show_error=False)
