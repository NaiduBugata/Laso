import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { Public } from '../../common/decorators/auth.decorators';
import { AppConfigRecord, AppConfigRecordDocument } from '../../database/schemas/comms-support-admin-reliability.schemas';
import { SupportedLocale } from '../../contracts/enums';

@Injectable()
export class AppConfigService {
  constructor(
    @InjectModel(AppConfigRecord.name)
    private readonly configModel: Model<AppConfigRecordDocument>,
  ) {}

  async getBootstrap(): Promise<Record<string, unknown>> {
    const record = await this.configModel.findOne({ key: 'bootstrap' }).lean().exec();
    const value = (record?.value || {}) as Record<string, unknown>;
    return {
      minSupportedVersions: value.minSupportedVersions || { android: '15.0.0', ios: '15.0.0' },
      social_media: value.social_media || {
        terms_url: null,
        privacy_url: null,
        data_safety_url: null,
        refund_policy_url: null,
        contact_email: 'support@laso.example',
      },
      legalDocumentsConfigured: Boolean(value.legalDocumentsConfigured),
      defaultRegion: value.defaultRegion || 'thimphu',
      defaultCurrency: value.defaultCurrency || 'BTN',
      defaultCenter: value.defaultCenter || {
        latitude: 27.4728,
        longitude: 89.6393,
        city: 'Thimphu',
      },
      supportedLocales: Object.values(SupportedLocale),
    };
  }
}

@ApiTags('App Config')
@Controller('api/v1/config')
export class AppConfigController {
  constructor(private readonly appConfig: AppConfigService) {}

  @Public()
  @Get('bootstrap')
  @ApiOperation({ summary: 'Bootstrap application configuration, minimum versions, legal URLs and regional defaults' })
  bootstrap() {
    return this.appConfig.getBootstrap();
  }
}

@Module({
  controllers: [AppConfigController],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
