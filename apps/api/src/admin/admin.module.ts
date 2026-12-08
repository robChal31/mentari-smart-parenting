import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminExportService } from './admin-export.service';

@Module({ controllers: [AdminController], providers: [AdminService, AdminExportService] })
export class AdminModule {}
