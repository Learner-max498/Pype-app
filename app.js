import { 
    getOrCreatePypeId,
    checkPypeIdExists,
    getPendingTransfers,
    updateTransferStatus
} from './supabase.js';
import { SUPABASE_CONFIG } from './config.js';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const supabase = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
const STORAGE_BUCKET = 'pype-files';

async function sendFile(senderId, receiverId, file) {
    try {
        const receiverExists = await checkPypeIdExists(receiverId);
        if (!receiverExists) {
            throw new Error('Receiver Pype ID not found');
        }
        
        const timestamp = Date.now();
        const randomId = Math.random().toString(36).substring(2, 10);
        const safeFileName = file.name.replace(/[^a-zA-Z0-9.]/g, '_');
        const filePath = `${senderId}/${timestamp}_${randomId}_${safeFileName}`;
        
        const { error: uploadError } = await supabase.storage
            .from(STORAGE_BUCKET)
            .upload(filePath, file);
        
        if (uploadError) throw uploadError;
        
        const { data: urlData } = supabase.storage
            .from(STORAGE_BUCKET)
            .getPublicUrl(filePath);
        
        const publicUrl = urlData.publicUrl;
        
        const { error: transferError } = await supabase
            .from('transfers')
            .insert([{
                sender_id: senderId,
                receiver_id: receiverId,
                file_name: file.name,
                file_url: publicUrl,
                file_path: filePath,
                size: file.size,
                content_type: file.type,
                status: 'pending',
                created_at: new Date().toISOString()
            }]);
        
        if (transferError) throw transferError;
        
        return { success: true };
        
    } catch (error) {
        console.error('Send error:', error);
        throw error;
    }
}

async function receiveFile(transfer) {
    try {
        let fileUrl = transfer.file_url;
        
        if (!fileUrl && transfer.file_path) {
            const { data: urlData } = supabase.storage
                .from(STORAGE_BUCKET)
                .getPublicUrl(transfer.file_path);
            fileUrl = urlData.publicUrl;
        }
        
        if (!fileUrl) throw new Error('File URL not found');
        
        const response = await fetch(fileUrl);
        if (!response.ok) throw new Error('Failed to fetch file');
        
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = transfer.file_name;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
            updateTransferStatus(transfer.id, 'downloaded');
            
            setTimeout(async () => {
                if (transfer.file_path) {
                    await supabase.storage
                        .from(STORAGE_BUCKET)
                        .remove([transfer.file_path]);
                }
            }, 60000);
        }, 1000);
        
        return true;
        
    } catch (error) {
        console.error('Receive error:', error);
        throw error;
    }
}

function showNotification(message, type = 'info') {
    const existing = document.querySelectorAll('.notification');
    existing.forEach(n => n.remove());
    
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentNode) notification.remove();
    }, 3000);
}

function formatFileSize(bytes) {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function getFileIcon(contentType) {
    if (!contentType) return 'fa-file';
    if (contentType.startsWith('video/')) return 'fa-file-video';
    if (contentType.startsWith('image/')) return 'fa-file-image';
    if (contentType.includes('pdf')) return 'fa-file-pdf';
    if (contentType.includes('zip')) return 'fa-file-archive';
    return 'fa-file';
}

export {
    getOrCreatePypeId,
    sendFile,
    receiveFile,
    getPendingTransfers,
    formatFileSize,
    getFileIcon,
    showNotification
};