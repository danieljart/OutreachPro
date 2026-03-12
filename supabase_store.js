const fs = require('fs-extra');
const path = require('path');

class SupabaseStore {
    constructor(supabase, bucketName = 'whatsapp-sessions') {
        this.supabase = supabase;
        this.bucketName = bucketName;
    }

    async sessionExists({ session }) {
        const { data, error } = await this.supabase
            .storage
            .from(this.bucketName)
            .list('', {
                search: `${session}.zip`
            });

        if (error) {
            console.error('Error checking if session exists:', error);
            return false;
        }

        return data.length > 0;
    }

    async save({ session }) {
        const filePath = `${session}.zip`;
        const fileName = path.basename(filePath);
        const fileBuffer = await fs.readFile(filePath);

        const { error } = await this.supabase
            .storage
            .from(this.bucketName)
            .upload(fileName, fileBuffer, {
                upsert: true,
                contentType: 'application/zip'
            });

        if (error) {
            console.error('Error saving session to Supabase:', error);
        }
    }

    async extract({ session, path: targetPath }) {
        const fileName = `${session}.zip`;
        const { data, error } = await this.supabase
            .storage
            .from(this.bucketName)
            .download(fileName);

        if (error) {
            console.error('Error downloading session from Supabase:', error);
            return;
        }

        const buffer = Buffer.from(await data.arrayBuffer());
        await fs.writeFile(targetPath, buffer);
    }

    async delete({ session }) {
        const fileName = `${session}.zip`;
        const { error } = await this.supabase
            .storage
            .from(this.bucketName)
            .remove([fileName]);

        if (error) {
            console.error('Error deleting session from Supabase:', error);
        }
    }
}

module.exports = SupabaseStore;
